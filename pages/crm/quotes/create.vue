<template>
  <div class="p-5">
    <PageHeader
      :title="t('crm.quotes.create.heading')"
      :subtitle="deal ? t('crm.quotes.create.subheading', { title: deal.title }) : undefined"
      @back="goBack()"
    />
    <!-- This form only covers the line items/scope/status/validity date:
    reference number, credit days, price type, VAT/WHT, discounts, and notes
    all live on the full editor this redirects to right after creation. That
    split isn't obvious from "Create Quote" alone, so spell it out rather
    than letting a rep think the quote got cut off partway. Sits right under
    PageHeader (pulled up into its bottom margin) so it reads as part of it. -->
    <p v-if="deal" class="-mt-3 mb-4 text-xs font-medium text-(--color-primary)">{{ t('crm.quotes.create.stepLabel') }}</p>

    <UAlert
      v-if="deal && estimateNotice"
      class="mb-4"
      :color="estimateNotice === 'fromEstimate' ? 'info' : 'warning'"
      variant="subtle"
      icon="material-symbols:calculate-outline"
      :title="t(`scoping.estimate.${estimateNotice}`)"
      data-cy="quote-from-estimate"
    />

    <div v-if="!deal" class="py-12 text-center text-(--color-gray)">
      {{ t('crm.quotes.create.missingDeal') }}
    </div>

    <!-- Deliberately minimal: validity date, status, Scope of Work, and line
    items only; the reference/credit-days/price-type/VAT/WHT/notes/
    attachments fields all live on the full edit page this redirects to
    right after creation (pages/crm/quotes/[id].vue). Mirrors the old
    AddQuoteModal's create surface, just as a full page instead of a modal. -->
    <ContainerTemplate v-else>
      <div v-if="templateOptions.length > 0" class="mb-4 flex items-end gap-2">
        <InputSelect
          v-model="selectedTemplateId"
          :options="templateOptions"
          :label="t('crm.quotes.create.useTemplate')"
          :placeholder="t('crm.quotes.create.useTemplatePlaceholder')"
          name="template_id"
          class="w-full sm:w-72"
        />
        <UButton
          v-if="selectedTemplateId"
          icon="material-symbols:delete-outline"
          variant="ghost"
          color="error"
          :aria-label="t('crm.quotes.create.deleteTemplate')"
          @click="requestDeleteTemplate"
        />
      </div>

      <Form @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputDatePicker v-model="form.validity_date" :label="t('crm.quotes.editor.dueDate')" name="validity_date" />
          <InputSelect v-model="form.status" :options="quoteStatusOptions" :label="t('crm.quotes.editor.status')" name="status" rules="required" />
        </div>

        <InputTextarea
          v-model="form.scope_of_work"
          :label="t('crm.quotes.editor.scopeOfWork')"
          :placeholder="t('crm.quotes.editor.scopeOfWorkPlaceholder')"
          name="scope_of_work"
          rows="4"
          autoresize
          maxrows="16"
          class="mt-3"
        />

        <div class="mt-4">
          <CrmQuoteItemsEditor v-model="items" />
        </div>

        <div class="mt-4 flex gap-3">
          <ButtonPrimary :label="t('crm.quotes.create.save')" type="submit" :loading="loading" data-cy="quote-create-submit" />
          <ButtonPrimary :label="t('crm.quotes.editor.cancel')" cancel data-cy="quote-create-cancel" @click="goBack()" />
        </div>
      </Form>
    </ContainerTemplate>

    <CrmConfirmDeleteModal
      v-model:open="deleteTemplateOpen"
      :name="selectedTemplateName"
      @confirm="onDeleteTemplate"
    />

    <CrmSupersedeAcceptedQuotesModal :supersede="supersede" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import type { QuoteUpdatePayload } from '~/stores/quotes'

const { t } = useI18n()
const showFieldErrors = useApiFieldErrors()
const { quoteStatusOptions, quoteStatusLabel } = useQuoteStatusColor()

useHead({ title: t('crm.quotes.create.pageTitle') })

const route = useRoute()
const { success, error } = useNotify()
const { toDateInputValue } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const dealsStore = useDealsStore()
const quotesStore = useQuotesStore()
const quoteTemplatesStore = useQuoteTemplatesStore()
const goBack = useBackNavigation('/crm/deals')

const dealId = computed(() => Number(route.query.deal_id))
const deal = computed(() => dealsStore.items.find(d => d.id === dealId.value) ?? null)

onMounted(() => {
  // fetchOne, not fetchAll: this page only ever needs this one Deal (the
  // one it's creating a Quote for), and fetchAll's 200-row cache
  // (newest-first) can miss an older one entirely; the Deal pre-fill below
  // would otherwise silently not happen for an older Deal.
  if (!dealsStore.items.some(d => d.id === dealId.value)) dealsStore.fetchOne(dealId.value).catch(notifyApiError)
  quoteTemplatesStore.fetchAll().catch(notifyApiError)
})

const templateOptions = computed(() => quoteTemplatesStore.items.map(t => ({ label: t.name, value: String(t.id) })))
const selectedTemplateId = ref('')
const selectedTemplateName = computed(() => quoteTemplatesStore.items.find(t => t.id === Number(selectedTemplateId.value))?.name ?? '')
// Pricing/tax fields a Quote Template carries that this step-1 form has no
// field for (they live on the full editor, step 2): stashed here and merged
// into the Quote right after creation, in onSubmit below, so applying a
// template doesn't require the rep to re-visit step 2 just to re-enter them.
const appliedTemplateOverrides = ref<Pick<QuoteUpdatePayload, 'price_type' | 'vat_enabled' | 'wht_enabled' | 'wht_rate' | 'discount_total' | 'notes'> | null>(null)
// Snapshot of scope_of_work/items from right before the *first* template in
// a row was applied: restored verbatim if the rep clears the picker or
// deletes the applied template, so backing out of "start from template"
// doesn't leave a half-reverted form (items/scope from the template, but no
// tax overrides). Only taken once per template-picking streak (guarded by
// `!previousId` below) so picking Template B right after Template A doesn't
// snapshot A's state instead of the original pre-template one.
const preTemplateSnapshot = ref<{ scopeOfWork: string, items: QuoteItemRow[] } | null>(null)

watch(selectedTemplateId, (id, previousId) => {
  if (!id) {
    if (preTemplateSnapshot.value) {
      form.scope_of_work = preTemplateSnapshot.value.scopeOfWork
      items.value = preTemplateSnapshot.value.items
      preTemplateSnapshot.value = null
    }
    appliedTemplateOverrides.value = null
    return
  }
  const template = quoteTemplatesStore.items.find(t => t.id === Number(id))
  if (!template) return
  if (!previousId) preTemplateSnapshot.value = { scopeOfWork: form.scope_of_work, items: items.value }
  form.scope_of_work = template.scope_of_work
  items.value = template.items.map(item => ({
    key: nextItemKey++,
    description: item.description,
    qty: item.qty,
    price: item.price,
    product_id: item.product_id ? String(item.product_id) : null,
    kind: item.product_id ? 'product' : 'scope',
    discount_percent: item.discount_percent ?? 0,
  }))
  appliedTemplateOverrides.value = {
    price_type: template.price_type,
    vat_enabled: template.vat_enabled,
    wht_enabled: template.wht_enabled,
    wht_rate: template.wht_rate,
    discount_total: template.discount_total,
    notes: template.notes,
  }
})

const deleteTemplateOpen = ref(false)
const requestDeleteTemplate = () => { if (selectedTemplateId.value) deleteTemplateOpen.value = true }

const onDeleteTemplate = async () => {
  if (!selectedTemplateId.value) return
  try {
    await quoteTemplatesStore.remove(Number(selectedTemplateId.value))
    // Triggers the watcher above (clears to '') which restores
    // preTemplateSnapshot the same way manually clearing the picker does.
    selectedTemplateId.value = ''
    success(t('crm.quotes.create.deleteTemplateSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

const form = reactive({
  // Pre-filled: a quote with no validity date never gets the "expiring"
  // alert. The rep can change or clear it.
  validity_date: toDateInputValue(addDays(new Date(), DEFAULT_QUOTE_VALIDITY_DAYS)),
  status: 'draft' as QuoteStatus,
  scope_of_work: '',
})

let nextItemKey = 0
const items = ref<QuoteItemRow[]>([])

// Declared here (before the Deal pre-fill watch below) so that watch can
// call `markClean()` once it settles; otherwise this page would read as
// "dirty" the instant the Deal resolves, before the rep has touched
// anything, since every quote here is created pre-filled from its Deal.
const { markClean } = useUnsavedChangesGuard(() => [form, items.value])

// Pre-fills from the parent Deal (FR-CRM-046): Scope of Work gets the Deal's
// title (project-level narrative), and one line item seeds qty:1/price:
// deal.value so a simple one-line quote doesn't start from a completely
// blank form; description starts blank since its narrative now lives in
// Scope of Work above. Both fire once, as soon as `deal` resolves (fetchAll
// above may still be in flight on first render).
// `?from=estimate` (the Deal's Brief & estimate tab): one line per estimated
// part, and a scope of work from the brief. Without a usable estimate the
// Deal's own pre-fill below stands, and the page says so.
const fromEstimate = route.query.from === 'estimate'
const estimateNotice = ref<'fromEstimate' | 'loadFailed' | 'nothingPriced' | null>(null)
const scopingStore = useScopingStore()
const { scopeLabels } = useScopingLabels()
const fillFromEstimate = async (id: number) => {
  if (estimateNotice.value) return
  try {
    const [estimate, brief] = await Promise.all([scopingStore.fetchEstimate(id), scopingStore.fetchBrief('deal', id)])
    const lines = estimate ? estimateQuoteItems(estimate) : []
    if (!lines.length) {
      estimateNotice.value = 'nothingPriced'
      return
    }
    items.value = lines.map(line => ({ key: nextItemKey++, ...line, product_id: null, kind: 'scope', discount_percent: 0 }))
    form.scope_of_work = scopeOfWorkFrom(brief, estimate, scopeLabels())
    estimateNotice.value = 'fromEstimate'
    markClean()
  } catch {
    estimateNotice.value = 'loadFailed'
  }
}

watch(deal, (value) => {
  if (!value) return
  form.scope_of_work = value.title
  if (items.value.length === 0) {
    items.value = [{ key: nextItemKey++, description: '', qty: 1, price: value.value, product_id: null, kind: 'scope', discount_percent: 0 }]
  }
  markClean()
  if (fromEstimate) fillFromEstimate(value.id)
}, { immediate: true })

// Keyed by dealId: a quote's line items/pricing/scope_of_work are specific
// to the Deal being quoted, so a stale draft left over from creating a quote
// for a *different* Deal must never be offered here; restoring it would
// silently attach that other Deal's pricing/items to this one.
const { discardDraft, offerRestoreIfFound } = useDraftAutosave(
  `crm-quote-create:${dealId.value}${fromEstimate ? ':estimate' : ''}`,
  () => ({ form, items: items.value }),
  (saved) => {
    Object.assign(form, saved.form)
    items.value = saved.items
  },
)
onMounted(offerRestoreIfFound)

const { loading, guard } = useSubmitGuard()

const notifyQuoteError = useQuoteErrorNotifier()
// Creating it as Accepted while the Deal already has an Accepted quote asks
// to reject that one first, same as the editor and the Deal's Quotes tab.
const supersede = useSupersedeAcceptedQuotes()

const onSubmit = guard(async (_values?: unknown, actions?: SubmissionContext) => {
  if (!deal.value) return
  // An Accepted/Rejected quote is read-only once it exists, so the
  // template's pricing PUT below couldn't follow a create in that status:
  // create it as a Draft and let that PUT move it to the chosen status.
  const deferStatus = !!appliedTemplateOverrides.value && isQuoteLocked(form.status)
  const dealIdValue = deal.value.id
  let created
  try {
    const others = form.status === 'accepted' ? await supersede.loadOtherAccepted(dealIdValue, 0) : []
    created = await supersede.acceptAfterResolving(others, () => quotesStore.add(dealIdValue, {
      items: serializeQuoteItems(items.value),
      scope_of_work: form.scope_of_work,
      validity_date: form.validity_date ? new Date(form.validity_date) : null,
      status: deferStatus ? 'draft' : form.status,
    }))
    if (!created) return
  } catch (err) {
    // A 422's fields (item qty/price/discount, validity_date) onto their
    // inputs; a 409 (e.g. another quote already Accepted) in words.
    if (actions && showFieldErrors(err, actions.setErrors, quoteFormFieldNames(items.value), {
      fieldMap: quoteItemFieldMap(items.value),
    })) return
    notifyQuoteError(err)
    return
  }

  // A template was applied above (items/scope_of_work only, this step-1
  // form has no fields for price_type/VAT/WHT/discount/notes), apply the
  // rest of it now via the full-payload PUT, same pattern as
  // stores/quotes.ts's updateStatus (rebuild from the just-loaded Quote), so
  // the rep doesn't have to re-enter them on step 2. Kept in its own
  // try/catch, separate from the create call above: the Quote already exists
  // server-side at this point, so a failure here should still land the rep
  // on the editor (with a warning to double-check tax fields) rather than
  // showing a blocking error that invites a duplicate-creating retry.
  if (appliedTemplateOverrides.value) {
    try {
      const updatePayload: QuoteUpdatePayload = {
        items: created.items,
        scope_of_work: created.scope_of_work,
        validity_date: created.validity_date,
        status: deferStatus ? form.status : created.status,
        reference_number: created.reference_number ?? null,
        issue_date: created.issue_date,
        credit_days: created.credit_days,
        internal_notes: created.internal_notes ?? null,
        ...appliedTemplateOverrides.value,
      }
      await quotesStore.update(created.id, updatePayload)
    } catch {
      // With a deferred status the quote is still a Draft: say so, or the
      // rep would think it was Accepted/Rejected as picked.
      error(deferStatus
        ? t('crm.quotes.create.templateAndStatusFailed', { status: quoteStatusLabel(form.status) })
        : t('crm.quotes.create.templateApplyFailed'))
    }
  }

  success(t('crm.quotes.create.createSuccess'))
  markClean()
  discardDraft()
  // `continue=1` tells the editor page (pages/crm/quotes/[id].vue) this is
  // a fresh landing from step 1, not a rep coming back to an existing
  // quote later; it shows a one-time "add the rest of the details" banner
  // there only for this navigation, not every time the quote is opened.
  navigateTo(`/crm/quotes/${created.id}?continue=1`)
})
</script>
