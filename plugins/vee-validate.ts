import { configure, defineRule, Form, Field, ErrorMessage } from 'vee-validate'
// 4.15 dropped the default export; `all` is the same name → rule map.
import { all as AllRules } from '@vee-validate/rules'
import { localize, setLocale } from '@vee-validate/i18n'
import en from '@vee-validate/i18n/dist/locale/en.json'
import th from '@vee-validate/i18n/dist/locale/th.json'

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.component('Form', Form)
  nuxtApp.vueApp.component('Field', Field)
  nuxtApp.vueApp.component('ErrorMessage', ErrorMessage)

  setLocale(localStorage.getItem('lang') || 'th')

  Object.entries(AllRules).forEach(([rule, validator]) => {
    defineRule(rule, validator)
  })

  // awesome-phonenumber carries every country's metadata (~340 KB raw, the
  // biggest library in the app), so it loads the first time a phone field
  // validates rather than with every page; vee-validate awaits async rules.
  defineRule('phone', async (value: string) => {
    const regex = /\D/g
    const phoneNumber = value.replace(regex, '') || ''
    const { parsePhoneNumber } = await import('awesome-phonenumber')
    const pn = parsePhoneNumber(phoneNumber, { regionCode: 'TH' })
    return pn.valid
  })

  // Thai tax ID: 13 digits with a valid check digit, dashes/spaces allowed.
  defineRule('tax_id', (value: string) => !value || isValidThaiTaxId(value))

  // An amount above zero. A `thousands` InputText hands the validator its
  // formatted text ("250,000"), which min_value reads as NaN: strip the
  // separators first.
  defineRule('positive_amount', (value: unknown) => Number(String(value ?? '').replace(/,/g, '')) > 0)

  // A Deal's Expected Close Date once it's past the early stages
  // (useDealCloseDateRules decides when the rule applies).
  defineRule('close_date_required', (value: unknown) => Boolean(String(value ?? '').trim()))

  // A name with at least 2 letters/digits once trimmed ("-" or "." isn't a
  // name); pair with `required` (useRecordName.ts).
  defineRule('record_name', (value: unknown) => isMeaningfulName(value))

  // Rich-text notes (CrmRichTextEditor): the limits apply to the text the
  // reader sees (`rich_max:4000`) and to the stored HTML (the API's 20000
  // bytes hard cap). Empty is `required`'s job: the editor emits '' for it.
  defineRule('rich_max', (value: unknown, [limit]: string[]) => plainText(String(value ?? '')).length <= Number(limit))
  defineRule('rich_bytes', (value: unknown) => richTextBytes(String(value ?? '')) <= RICH_TEXT_MAX_BYTES)

  // A date-only 'YYYY-MM-DD' that isn't after today (local day): when
  // something already happened, e.g. an outcome review's decision date.
  defineRule('not_future_date', (value: unknown) => {
    const day = String(value ?? '')
    return !day || day <= toDateOnlyLocal(new Date())
  })
})

// Today's local 'YYYY-MM-DD' (never toISOString's UTC day).
const toDateOnlyLocal = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

configure({
  generateMessage: localize({
    th: {
      messages: {
        ...th.messages,
        required: 'กรุณาระบุ {field}',
        phone: 'รูปแบบเบอร์โทรไม่ถูกต้อง',
        tax_id: 'เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลักที่ถูกต้อง',
        positive_amount: '{field} ต้องมากกว่า 0',
        close_date_required: 'กรุณาระบุวันที่คาดว่าจะปิดดีล เมื่อดีลผ่านช่วงคัดกรองแล้ว',
        record_name: '{field} ต้องมีตัวอักษรหรือตัวเลขอย่างน้อย 2 ตัว',
        not_future_date: '{field} ต้องไม่เกินวันนี้',
        rich_max: 'ข้อความยาวเกินกำหนด',
        rich_bytes: 'ข้อความและการจัดรูปแบบยาวเกินกำหนด กรุณาตัดทอน',
      },
    },
    en: {
      messages: {
        ...en.messages,
        phone: 'Enter a valid phone number',
        tax_id: 'Tax ID must be a valid 13-digit number',
        positive_amount: '{field} must be more than 0',
        close_date_required: 'Set an expected close date: this deal is past the qualifying stages',
        record_name: '{field} needs at least 2 letters or digits',
        not_future_date: '{field} can\'t be in the future',
        rich_max: 'The text is too long',
        rich_bytes: 'The text and its formatting are too long: shorten it',
      },
    },
  }),
})
