<template>
  <ContainerTemplate v-if="deal">
    <!-- The Overview tab's form; the page's right rail (Next step, Recent
         activity, Linked Records, Owner History) is the detail layout's,
         pages/crm/deals/[id].vue. -->
    <UAlert
      v-if="showContractGateWarning"
      class="mb-4"
      color="warning"
      variant="subtle"
      icon="material-symbols:warning-outline"
      :title="t('crm.deals.detail.contractRequiredWarning')"
    />
    <Form @submit="onSave">
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <InputText v-model="form.title" :label="t('crm.deals.detail.dealTitle')" name="title" rules="required" />
        <!-- While an Accepted quote drives the value (value_quote_id), the
             API owns it: read-only here, with a link to that quote. -->
        <div>
          <InputText
            v-model="form.value"
            :label="t('crm.deals.detail.dealValue')"
            thousands
            :decimals="2"
            name="value"
            rules="required"
            :disable="valueFromQuote"
            data-cy="deal-value-input"
          />
          <CrmDealValueQuoteHint :deal="deal" class="mt-1" />
        </div>
        <InputSelect v-model="form.stage" :options="pipelineStagesStore.activeOptions" :label="t('crm.deals.detail.stage')" name="stage" rules="required" />
        <div>
          <InputText
            v-model.number="form.probability"
            type="number"
            min="0"
            max="100"
            :label="t('crm.deals.detail.probability')"
            name="probability"
            rules="required|min_value:0|max_value:100"
          />
          <UProgress class="mt-1" :model-value="form.probability" :color="probabilityColor" size="sm" />
        </div>
        <div>
          <InputSelect v-model="form.forecast_category" :options="FORECAST_CATEGORY_OPTIONS" :label="t('crm.deals.detail.forecastCategory')" name="forecast_category" />
          <UBadge v-if="form.forecast_category" class="mt-1" :color="forecastCategoryColor(form.forecast_category)" variant="subtle">{{ form.forecast_category }}</UBadge>
        </div>
        <!-- Required once the Deal is past the qualifying stages (useDealCloseDateRules). -->
        <InputDatePicker
          v-model="form.expected_close_date"
          :label="t('crm.deals.detail.expectedCloseDate')"
          name="expected_close_date"
          :rules="closeDateRules"
          data-cy="deal-expected-close-date"
        />
        <!-- Anyone who can edit the deal may hand it on (audited
             server-side as "reassigned"). -->
        <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" />
        <InputSelect
          v-if="pipelineStagesStore.isLostStage(form.stage)"
          v-model="form.lost_reason"
          :options="LOST_REASON_OPTIONS"
          :label="t('crm.deals.detail.lostReason')"
          :placeholder="t('crm.deals.detail.lostReasonPlaceholder')"
          name="lost_reason"
          rules="required"
        />
        <CrmCustomFieldInputs v-model="form.custom_fields" entity="deal" :stored="deal.custom_fields" />
        <!-- Optional groups, folded while empty. -->
        <CrmMoreDetails :filled="moreDetailsFilled" :fields="MORE_DETAILS_FIELDS" :hint="t('crm.components.recordDetail.moreDetails.dealHint')">
          <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
            <InputSelect
              v-model="form.business_unit"
              :options="BUSINESS_UNIT_OPTIONS"
              :label="t('crm.deals.detail.businessUnit')"
              :placeholder="t('crm.deals.detail.businessUnitPlaceholder')"
              name="business_unit"
            />
            <CrmBusinessUnitItemField
              v-if="form.business_unit"
              v-model="form.business_unit_item"
              :business-unit="form.business_unit"
              :company-id="deal?.company_id ?? null"
              :options="businessUnitItemOptions"
            />
          </div>
          <CrmAdAttributionFields v-model="form.attribution" />
        </CrmMoreDetails>
      </div>
      <FormSaveBar
        :dirty="dirty"
        :loading="loading"
        :save-label="t('crm.deals.detail.saveChanges')"
        save-data-cy="deal-save"
        @discard="discardChanges"
      />
    </Form>
  </ContainerTemplate>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { BUSINESS_UNIT_OPTIONS, FORECAST_CATEGORY_OPTIONS, LOST_REASON_OPTIONS, stageDefaultForecastCategory } from '~/constants/mockData'

const { t } = useI18n()
const showFieldErrors = useApiFieldErrors()

const { success } = useNotify()
const notifyStageChangeError = useStageChangeErrorNotifier()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const productsStore = useProductsStore()
const pipelineStagesStore = usePipelineStagesStore()
const { definitions: customFieldDefs, fieldNames: customFieldNames } = useCustomFields('deal')

// Colors the Probability progress bar by simple magnitude thresholds; not
// stage-derived like forecastCategoryColor, since a rep can freely override
// this number away from its stage default. A neutral→green scale, never red:
// a low probability is an early-stage deal, not an error state.
const probabilityColor = computed<'neutral' | 'info' | 'warning' | 'success'>(() => {
  const probability = Number(form.probability) || 0
  if (probability < 25) return 'neutral'
  if (probability < 50) return 'info'
  if (probability < 75) return 'warning'
  return 'success'
})

const { dealId, deal } = useCurrentDeal()
// The value follows the Deal's Accepted quote (server-side sync): read-only.
const valueFromQuote = computed(() => Boolean(deal.value?.value_quote_id))

// FR-CRM-045's Won gate: surfaced here proactively (instead of only as a
// generic 422 toast after the fact) so a rep sees it before trying to move
// Stage to Won at all. Shared with the Contracts tab (useContractGate) so
// the rule can't drift between the two.
const { showContractGateWarning } = useContractGate(dealId, deal)

onMounted(() => {
  if (productsStore.items.length === 0) productsStore.fetchAll().catch(notifyApiError)
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyApiError)
})

// Provided by the detail layout (pages/crm/deals/[id].vue), which owns the
// Create Project modal: saving Stage = Won here runs the same hand-off as
// the stage stepper's Won.
const { onDealWon } = injectDealWonHandoff()

const form = reactive({
  title: deal.value?.title || '',
  value: deal.value?.value || 0,
  stage: deal.value?.stage || 'Lead',
  // undefined (an empty input) when neither the Deal nor the stage config has
  // a number yet; saved as null, and the API applies the stage default.
  probability: (deal.value?.probability ?? pipelineStagesStore.defaultProbability(deal.value?.stage || 'Lead') ?? undefined) as number | undefined,
  lost_reason: deal.value?.lost_reason || '',
  forecast_category: deal.value?.forecast_category || stageDefaultForecastCategory(deal.value?.stage || 'Lead'),
  expected_close_date: deal.value?.expected_close_date ? toDateInputValue(deal.value.expected_close_date) : '',
  assigned_to: deal.value?.assigned_to ? String(deal.value.assigned_to) : '',
  business_unit: (deal.value?.business_unit || '') as BusinessUnit | '',
  business_unit_item: deal.value?.business_unit_item || '',
  custom_fields: customFieldFormValues(deal.value?.custom_fields),
  attribution: adAttributionOf(deal.value),
})

// Re-baselined (markClean) once each loaded Deal has been hydrated into the
// form below, and after every successful save: the snapshot taken here is
// usually the still-empty pre-load form.
const { markClean, isDirty, dirty } = useUnsavedChangesGuard(() => form)
const { info } = useNotify()

// The form's non-stage fields as the given Deal would fill them.
const nonStageFields = (value: Deal) => JSON.stringify([
  value.title,
  value.value,
  value.expected_close_date ? toDateInputValue(value.expected_close_date) : '',
  value.assigned_to ? String(value.assigned_to) : '',
  value.business_unit || '',
  value.business_unit_item || '',
  customFieldFormValues(value.custom_fields),
  adAttributionOf(value),
])
const formNonStageFields = () => JSON.stringify([form.title, form.value, form.expected_close_date, form.assigned_to, form.business_unit, form.business_unit_item, form.custom_fields, form.attribution])

// Deal loads asynchronously now (fetched on mount), so the form is (re)populated
// once the record arrives instead of only at setup time. `hydrating` suppresses
// the business_unit/stage watchers below during this; otherwise setting
// business_unit/stage here would immediately wipe/re-default fields set a
// couple lines later.
//
// The same Deal changing underneath an edited form (the header's stage
// stepper / Mark Won / Mark Lost, added 2026-10-01) only takes the stage and
// its derived fields, so typed-but-unsaved edits elsewhere survive; and the
// form stays dirty, so leaving still asks.
let hydrating = false
let hydratedId: number | null = null
watch(deal, (value) => {
  if (!value) return
  if (hydratedId === value.id && isDirty() && formNonStageFields() !== nonStageFields(value)) {
    hydrating = true
    const stageChanged = form.stage !== value.stage
    form.stage = value.stage
    form.probability = value.probability ?? pipelineStagesStore.defaultProbability(value.stage) ?? undefined
    form.lost_reason = value.lost_reason || ''
    form.forecast_category = value.forecast_category || stageDefaultForecastCategory(value.stage)
    // A quote-synced value isn't the user's to keep: it follows the quote.
    if (value.value_quote_id) form.value = value.value
    nextTick(() => { hydrating = false })
    if (stageChanged) info(t('crm.deals.detail.stageChangedKeptEdits', { stage: value.stage }))
    return
  }
  hydrate(value)
}, { immediate: true })

// Fills the whole form from the Deal (a load, or Discard).
function hydrate (value: Deal) {
  hydratedId = value.id
  hydrating = true
  form.title = value.title
  form.value = value.value
  form.stage = value.stage
  form.probability = value.probability ?? pipelineStagesStore.defaultProbability(value.stage) ?? undefined
  form.lost_reason = value.lost_reason || ''
  form.forecast_category = value.forecast_category || stageDefaultForecastCategory(value.stage)
  form.expected_close_date = value.expected_close_date ? toDateInputValue(value.expected_close_date) : ''
  form.assigned_to = value.assigned_to ? String(value.assigned_to) : ''
  form.business_unit = value.business_unit || ''
  form.business_unit_item = value.business_unit_item || ''
  form.custom_fields = customFieldFormValues(value.custom_fields)
  form.attribution = adAttributionOf(value)
  nextTick(() => {
    hydrating = false
    markClean()
  })
}

// Discard (the save bar): back to the saved Deal.
const discardChanges = () => {
  if (deal.value) hydrate(deal.value)
}

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  computed(() => deal.value?.company_id ?? null),
  toRef(form, 'business_unit_item'),
  () => hydrating,
)

// Re-derives probability's default whenever stage changes manually (not during
// hydration); still freely editable afterwards. lost_reason only makes sense
// while Lost, so it's cleared once the stage moves elsewhere. forecast_category
// gets the same reset-to-new-stage-default treatment, still freely editable
// afterwards too.
watch(() => form.stage, (newStage) => {
  if (hydrating) return
  // The server's default for the new stage (PipelineStage.default_probability);
  // left empty when stages haven't loaded, and the API then applies it on save.
  form.probability = pipelineStagesStore.defaultProbability(newStage) ?? undefined
  form.forecast_category = stageDefaultForecastCategory(newStage)
  if (!pipelineStagesStore.isLostStage(newStage)) form.lost_reason = ''
})

// Business Unit + ad attribution: folded behind "More details" while empty.
const MORE_DETAILS_FIELDS = ['business_unit', 'business_unit_item', ...AD_ATTRIBUTION_FIELD_NAMES]
const moreDetailsFilled = computed(() => Boolean(form.business_unit) || hasAdAttribution(form.attribution))
const closeDateRules = useDealCloseDateRules(() => form.stage)

const { loading, guard } = useSubmitGuard()
// The inputs above, by name: where a 422's `fields` can be shown.
const DEAL_FORM_FIELDS = ['title', 'value', 'stage', 'probability', 'forecast_category', 'expected_close_date', 'assigned_to', 'business_unit', 'lost_reason', ...AD_ATTRIBUTION_FIELD_NAMES]
// Saving a Won deal with money attached into another stage: explained, or a
// manager gives a reason and the save is retried (useWonDealGuard).
const wonDealGuard = useWonDealGuard()

// Closing the Deal from this form (Stage set to Won/Lost) asks the Deal
// Outcome Factors review once the save lands (useOutcomePrompt).
const outcomePrompt = useOutcomePrompt()
const onSave = guard(async (_values?: unknown, actions?: SubmissionContext) => {
  if (!deal.value) return
  const wasWon = deal.value.status === 'won'
  const previousStatus = deal.value.status
  try {
    // PATCH with the fields this form renders: Company/Contact/Channel
    // aren't editable here, so they're left out and kept server-side (a full
    // PUT would resend this page's possibly stale copy of them).
    const id = deal.value.id
    const payload: DealPatchPayload = {
      title: form.title,
      value: Number(form.value) || 0,
      stage: form.stage as DealStage,
      status: pipelineStagesStore.statusForStage(form.stage),
      probability: typeof form.probability === 'number' ? form.probability : null,
      lost_reason: pipelineStagesStore.isLostStage(form.stage) ? (form.lost_reason as LostReason || null) : null,
      forecast_category: form.forecast_category as ForecastCategory || null,
      expected_close_date: form.expected_close_date ? new Date(form.expected_close_date) : null,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      business_unit: form.business_unit || null,
      business_unit_item: form.business_unit_item || null,
      // The one place a Deal's custom values are written: every active
      // field, null when empty (omitting it would keep them all).
      custom_fields: customFieldChanges(customFieldDefs.value, form.custom_fields),
      // Rendered by CrmAdAttributionFields, so this form owns them (omitted = kept).
      ...adAttributionPayload(form.attribution),
    }
    const updated = await wonDealGuard.patch(id, payload)
    if (!updated) return
    markClean()
    success(t('crm.deals.detail.updateSuccess'))
    const closedAs = dealOutcomeResult(updated.status)
    if (closedAs && closedAs !== previousStatus) {
      await outcomePrompt.askAndRecord('deal', updated.id, closedAs, { name: updated.title, stage: updated.stage, assignedTo: updated.assigned_to })
    }
    if (!wasWon && updated.status === 'won') await onDealWon(updated)
  } catch (err) {
    // A 422's fields (assigned_to no longer an active sales user, a missing
    // lost_reason, …) go onto their inputs; the Won gate keeps its own toast.
    if (!apiErrorHasFieldCode(err, 'stage', 'requires_signed_contract')
      && actions && showFieldErrors(err, actions.setErrors, [...DEAL_FORM_FIELDS, ...customFieldNames.value], {
      messages: { assigned_to: t('crm.deals.create.assigneeInvalid') },
    })) return
    notifyStageChangeError(err)
  }
})
</script>
