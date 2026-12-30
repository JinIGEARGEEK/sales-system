<template>
  <!-- Send a quote in one step (useQuoteSend). Two screens: first what to do
  (message, validity date, activity, follow-up task, stage), then, once the
  quote is Sent, the message and the ways to deliver it. Sent comes first
  because the PDF is stamped DRAFT until then. -->
  <UModal
    :open="open"
    :title="sent ? t('crm.quotes.send.sentTitle', { number }) : t('crm.quotes.send.title', { number })"
    :description="sent ? t('crm.quotes.send.sentDescription') : t('crm.quotes.send.description')"
    data-cy="send-quote-modal"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef">
        <div v-if="!sent" class="flex flex-col gap-4">
          <InputDatePicker
            v-model="form.validity_date"
            :label="t('crm.quotes.send.validity')"
            name="validity_date"
            rules="required"
            data-cy="send-quote-validity"
          />
          <p class="-mt-2 text-xs text-(--color-gray)">{{ t('crm.quotes.send.validityHint') }}</p>

          <InputTextarea
            v-model="form.message"
            :label="t('crm.quotes.send.messageLabel')"
            name="message"
            rows="9"
            data-cy="send-quote-message"
          />

          <div class="flex flex-col gap-3">
            <p class="text-sm font-medium">{{ t('crm.quotes.send.after') }}</p>
            <UCheckbox v-model="form.log_activity" :label="t('crm.quotes.send.logActivity')" data-cy="send-quote-log" />
            <UCheckbox v-model="form.add_task" :label="t('crm.quotes.send.addTask')" data-cy="send-quote-task" />
            <InputDatePicker
              v-if="form.add_task"
              v-model="form.task_due_date"
              :label="t('crm.quotes.send.taskDue')"
              name="task_due_date"
              rules="required"
              data-cy="send-quote-task-due"
            />
            <InputSelect
              v-if="stageOptions.length > 1"
              v-model="form.stage"
              :options="stageOptions"
              :label="t('crm.quotes.send.stage')"
              name="stage"
              data-cy="send-quote-stage"
            />
            <template v-if="needsCloseDate">
              <InputDatePicker
                v-model="form.expected_close_date"
                :label="t('crm.quotes.send.closeDate')"
                name="expected_close_date"
                rules="required"
                data-cy="send-quote-close-date"
              />
              <p class="-mt-1 text-xs text-(--color-gray)">{{ t('crm.quotes.send.closeDateHint') }}</p>
            </template>
          </div>
        </div>

        <div v-else class="flex flex-col gap-4" data-cy="send-quote-sent">
          <ul v-if="doneSteps.length > 0" class="flex flex-col gap-1">
            <li v-for="step in doneSteps" :key="step" class="flex items-center gap-1.5 text-sm" :data-cy="`send-quote-done-${step}`">
              <UIcon name="material-symbols:check" class="size-4 shrink-0 text-(--color-success-toast)" aria-hidden="true" />
              {{ t(`crm.quotes.send.steps.${step}`, { stage: form.stage }) }}
            </li>
          </ul>

          <InputTextarea
            v-model="form.message"
            :label="t('crm.quotes.send.messageLabel')"
            name="message"
            rows="9"
          />
          <p class="-mt-2 text-xs text-(--color-gray)" role="status" data-cy="send-quote-copy-state">
            {{ copied ? t('crm.quotes.send.copied') : t('crm.quotes.send.notCopied') }}
          </p>

          <div class="flex flex-wrap gap-2">
            <UButton
              icon="material-symbols:content-copy-outline"
              :label="t('crm.quotes.send.copy')"
              color="primary"
              :variant="copied ? 'outline' : 'solid'"
              data-cy="send-quote-copy"
              @click="onCopy"
            />
            <UButton
              v-if="lineHref"
              :href="lineHref"
              target="_blank"
              rel="noopener"
              icon="material-symbols:chat-outline"
              :label="t('crm.quotes.send.openLine')"
              color="neutral"
              variant="outline"
              data-cy="send-quote-line"
            />
            <UButton
              v-if="emailHref"
              :href="emailHref"
              icon="material-symbols:mail-outline"
              :label="t('crm.quotes.send.openEmail')"
              color="neutral"
              variant="outline"
              data-cy="send-quote-email"
            />
            <UButton
              icon="material-symbols:download"
              :label="t('crm.quotes.send.downloadAgain')"
              color="neutral"
              variant="ghost"
              loading-auto
              data-cy="send-quote-download"
              @click="() => downloadPdf(sent!)"
            />
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary v-if="sent" :label="t('crm.quotes.send.done')" data-cy="send-quote-close" @click="onUpdateOpen(false)" />
        <template v-else>
          <ButtonPrimary :label="t('crm.quotes.send.cancel')" cancel data-cy="send-quote-cancel" @click="onUpdateOpen(false)" />
          <ButtonPrimary
            :label="t('crm.quotes.send.confirm')"
            icon="material-symbols:send-outline"
            :loading="loading"
            :loading-auto="false"
            data-cy="send-quote-confirm"
            @click="validateThenSubmit(onSubmit)"
          />
        </template>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { QuoteSendStep, QuoteSendSubmit } from '~/composables/utils/useQuoteSend'

// Reka's select has no empty value, so "don't move the deal" needs its own.
const KEEP_STAGE = '__keep__'

const props = defineProps<{
  open: boolean
  // What the customer is about to get; the editor passes its unsaved edits.
  quote: Quote | null | undefined
  deal: Deal | null | undefined
  contact?: Pick<Contact, 'name' | 'email' | 'phone' | 'line_id'> | null
  // Saves the quote as Sent. Resolves the saved quote, or null when that
  // failed (the page has already said why): the dialog then stays as it is.
  save: (payload: QuoteSendSubmit) => Promise<Quote | null>
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()
const { messageFor, downloadPdf, runPlan } = useQuoteSend()
const { copyText, copyQuietly } = useCopyText()
const pipelineStagesStore = usePipelineStagesStore()
const userStore = useUserStore()

const number = computed(() => props.quote ? quoteLabel(props.quote) : '')
const openOrder = computed(() => openStageOrder(pipelineStagesStore.items))
const nextStages = computed(() => props.deal ? quoteSendStages(openOrder.value, props.deal) : [])
const stageOptions = computed<Select[]>(() => [
  { label: t('crm.quotes.send.keepStage', { stage: props.deal?.stage ?? '' }), value: KEEP_STAGE },
  ...nextStages.value.map(name => ({ label: name, value: name })),
])

const buildMessage = (validityDate: string) => props.quote && props.deal
  ? messageFor({
      quote: props.quote,
      deal: props.deal,
      contactName: props.contact?.name,
      senderName: `${userStore.first_name} ${userStore.last_name}`.trim(),
      validityDate,
    })
  : ''

// A missing or already passed date becomes the default: a quote sent with a
// past one would read as Expired straight away.
const defaultValidity = () => {
  const saved = props.quote?.validity_date ? toDateInputValue(props.quote.validity_date) : ''
  const today = toDateInputValue(new Date())
  return saved >= today ? saved : toDateInputValue(addDays(new Date(), DEFAULT_QUOTE_VALIDITY_DAYS))
}

const emptyForm = () => {
  const validity = defaultValidity()
  return {
    validity_date: validity,
    message: buildMessage(validity),
    log_activity: true,
    add_task: true,
    task_due_date: toDateInputValue(addDays(new Date(), QUOTE_FOLLOW_UP_DAYS)),
    stage: nextStages.value.includes(SEEDED_PROPOSAL_STAGE) ? SEEDED_PROPOSAL_STAGE : KEEP_STAGE,
    expected_close_date: '',
  }
}

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss, isDirty, markClean } = useModalForm(() => props.open, emptyForm)

const sent = ref<Quote | null>(null)
const copied = ref(false)
const doneSteps = ref<QuoteSendStep[]>([])
watch(() => props.open, (value) => {
  if (!value) return
  sent.value = null
  copied.value = false
  doneSteps.value = []
})

// The message follows the date and a contact that loads late, until the rep
// changes the wording. A rewrite of ours isn't an unsaved change of theirs.
let generated = form.message
watch(() => [props.open, form.validity_date, props.contact?.name] as const, ([isOpen], previous) => {
  if (!isOpen || sent.value) return
  const next = buildMessage(form.validity_date)
  const untouched = !isDirty()
  if (!previous?.[0] || form.message === generated) form.message = next
  generated = next
  if (untouched) markClean()
}, { flush: 'post' })

const pickedStage = computed(() => form.stage === KEEP_STAGE ? null : form.stage)
const needsCloseDate = computed(() => !!props.deal && quoteSendNeedsCloseDate(openOrder.value, props.deal, pickedStage.value))

// Once sent there's nothing left to lose: only the first screen asks before
// closing on unsaved changes.
const guardedUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const onUpdateOpen = (value: boolean) => sent.value ? emit('update:open', value) : guardedUpdateOpen(value)

const onSubmit = guard(async () => {
  const deal = props.deal
  if (!deal) return
  const wasCopied = await copyQuietly(form.message)
  const saved = await props.save({ validity_date: form.validity_date })
  if (!saved) return
  await downloadPdf(saved)
  doneSteps.value = await runPlan(saved, deal, {
    logActivity: form.log_activity,
    task: form.add_task ? { title: t('crm.quotes.send.taskTitle', { number: quoteLabel(saved) }), due_date: form.task_due_date } : null,
    stage: pickedStage.value,
    expected_close_date: needsCloseDate.value ? form.expected_close_date : null,
  }, props.contact?.name)
  copied.value = wasCopied
  sent.value = saved
})

const onCopy = async () => {
  copied.value = await copyText(form.message)
}

const lineHref = computed(() => contactHref('line', props.contact?.line_id))
const emailHref = computed(() => {
  const href = contactHref('email', props.contact?.email)
  if (!href) return null
  const subject = t('crm.quotes.send.emailSubject', { number: number.value, title: props.deal?.title ?? '' })
  return `${href}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(form.message)}`
})
</script>
