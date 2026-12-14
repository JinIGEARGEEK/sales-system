<template>
  <!-- The Deal Outcome Factors form body, inside the caller's vee-validate
  <Form>: the pop-up on a move to Won/Lost/Qualified/Disqualified
  (CrmOutcomeReviewModal) and the Outcome tab (CrmOutcomeTab). Required:
  main reason, decision date, what happened, and the competitor when a deal
  was lost to one. Everything else is optional and, with `collapsible`, sits
  behind "Add more detail" (open when any of it is filled). Deal-only
  sections (factors, competitor) are left out for a Lead. -->
  <div class="flex flex-col gap-4" data-cy="outcome-fields">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <InputSelect
        :model-value="form.primary_reason"
        :options="reasonOptions(result)"
        :label="t('crm.outcome.fields.primaryReason')"
        :placeholder="t('crm.outcome.fields.primaryReasonPlaceholder')"
        :disable="disabled"
        name="primary_reason"
        rules="required"
        data-cy="outcome-primary-reason"
        @update:model-value="setPrimary(String($event ?? ''))"
      />
      <InputDatePicker
        :model-value="form.decision_date"
        :label="t('crm.outcome.fields.decisionDate')"
        :disable="disabled"
        name="decision_date"
        rules="required|not_future_date"
        data-cy="outcome-decision-date"
        @update:model-value="set('decision_date', $event)"
      />
      <InputText
        v-if="competitorRequired"
        class="sm:col-span-2"
        :model-value="form.competitor_name"
        :label="t('crm.outcome.fields.competitorName')"
        :placeholder="t('crm.outcome.fields.competitorNamePlaceholder')"
        :disable="disabled"
        name="competitor_name"
        :rules="`required|max:${OUTCOME_MAX_NAME}`"
        data-cy="outcome-competitor-name"
        @update:model-value="set('competitor_name', String($event ?? ''))"
      />
      <InputTextarea
        class="sm:col-span-2"
        :model-value="form.summary"
        :label="t('crm.outcome.fields.summary')"
        :placeholder="t('crm.outcome.fields.summaryPlaceholder')"
        :disable="disabled"
        name="summary"
        :rules="`required|max:${OUTCOME_MAX_TEXT}`"
        rows="2"
        maxrows="6"
        autoresize
        data-cy="outcome-summary"
        @update:model-value="set('summary', $event)"
      />
    </div>

    <UButton
      v-if="collapsible"
      color="neutral"
      variant="link"
      class="self-start px-0"
      :icon="detailOpen ? 'material-symbols:expand-less' : 'material-symbols:expand-more'"
      :label="t('crm.outcome.modal.moreDetail')"
      :aria-expanded="detailOpen"
      aria-controls="outcome-more-detail"
      data-cy="outcome-more-detail-toggle"
      @click="toggleDetail"
    />

    <div v-show="!collapsible || detailOpen" id="outcome-more-detail" class="flex flex-col gap-5">
      <p v-if="collapsible" class="-mt-2 text-xs text-(--color-gray)">{{ t('crm.outcome.modal.moreDetailHint') }}</p>

      <fieldset class="flex flex-col gap-2">
        <legend class="mb-1 text-sm font-medium">
          {{ t('crm.outcome.fields.otherReasons') }}
          <span class="text-xs text-(--color-gray)">({{ t('crm.outcome.fields.otherReasonsHint', { max: OUTCOME_MAX_OTHER_REASONS }) }})</span>
        </legend>
        <div class="flex flex-wrap gap-1.5" data-cy="outcome-other-reasons">
          <UButton
            v-for="option in otherReasonOptions"
            :key="option.value"
            size="xs"
            color="neutral"
            :variant="form.other_reasons.includes(option.value) ? 'solid' : 'outline'"
            :aria-pressed="form.other_reasons.includes(option.value)"
            :disabled="disabled || (!form.other_reasons.includes(option.value) && form.other_reasons.length >= OUTCOME_MAX_OTHER_REASONS)"
            class="rounded-full"
            :label="option.label"
            @click="toggle('other_reasons', option.value)"
          />
        </div>
      </fieldset>

      <fieldset v-if="isDeal" class="flex flex-col gap-2" data-cy="outcome-factors">
        <legend class="text-sm font-medium">{{ t('crm.outcome.sections.factors') }}</legend>
        <p class="-mt-1 text-xs text-(--color-gray)">{{ t('crm.outcome.sections.factorsHint') }}</p>
        <div class="grid grid-cols-1 gap-x-4 gap-y-2 md:grid-cols-2">
          <label v-for="factor in OUTCOME_FACTORS" :key="factor" class="flex items-center justify-between gap-3 text-sm">
            <span class="min-w-0">{{ factorLabel(factor) }}</span>
            <USelect
              :model-value="form.factors[factor] ?? undefined"
              :items="ratingOptions"
              :disabled="disabled"
              :placeholder="'-'"
              size="sm"
              class="w-32 shrink-0"
              :data-cy="`outcome-factor-${factor}`"
              @update:model-value="setFactor(factor, $event as OutcomeRating | undefined)"
            />
          </label>
        </div>
      </fieldset>

      <fieldset v-if="isDeal" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <legend class="mb-2 text-sm font-medium">{{ t('crm.outcome.sections.competitor') }}</legend>
        <InputText
          v-if="!competitorRequired"
          :model-value="form.competitor_name"
          :label="t('crm.outcome.fields.competitorName')"
          :placeholder="t('crm.outcome.fields.competitorNamePlaceholder')"
          :disable="disabled"
          name="competitor_name"
          :rules="`max:${OUTCOME_MAX_NAME}`"
          data-cy="outcome-competitor-name"
          @update:model-value="set('competitor_name', String($event ?? ''))"
        />
        <UCheckbox
          class="self-end pb-2"
          :model-value="form.competitor_selected === true"
          :label="t('crm.outcome.fields.competitorSelected')"
          :disabled="disabled"
          data-cy="outcome-competitor-selected"
          @update:model-value="set('competitor_selected', $event === true ? true : (form.competitor_name ? false : null))"
        />
        <InputTextarea
          :model-value="form.competitor_advantage"
          :label="t('crm.outcome.fields.competitorAdvantage')"
          :disable="disabled"
          name="competitor_advantage"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('competitor_advantage', $event)"
        />
        <InputTextarea
          :model-value="form.competitor_price_feedback"
          :label="t('crm.outcome.fields.competitorPriceFeedback')"
          :disable="disabled"
          name="competitor_price_feedback"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('competitor_price_feedback', $event)"
        />
      </fieldset>

      <fieldset class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <legend class="mb-2 text-sm font-medium">{{ t('crm.outcome.sections.decision') }}</legend>
        <InputText
          :model-value="form.decision_maker"
          :label="t('crm.outcome.fields.decisionMaker')"
          :placeholder="t('crm.outcome.fields.decisionMakerPlaceholder')"
          :disable="disabled"
          name="decision_maker"
          :rules="`max:${OUTCOME_MAX_NAME}`"
          data-cy="outcome-decision-maker"
          @update:model-value="set('decision_maker', String($event ?? ''))"
        />
        <div class="flex flex-col gap-1.5 sm:col-span-2">
          <span class="text-sm">{{ t('crm.outcome.fields.decisionCriteria') }}</span>
          <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('crm.outcome.fields.decisionCriteria')" data-cy="outcome-decision-criteria">
            <UButton
              v-for="criterion in OUTCOME_DECISION_CRITERIA"
              :key="criterion"
              size="xs"
              color="neutral"
              :variant="form.decision_criteria.includes(criterion) ? 'solid' : 'outline'"
              :aria-pressed="form.decision_criteria.includes(criterion)"
              :disabled="disabled"
              class="rounded-full"
              :label="criterionLabel(criterion)"
              @click="toggle('decision_criteria', criterion)"
            />
          </div>
        </div>
        <InputTextarea
          :model-value="form.customer_feedback"
          :label="t('crm.outcome.fields.customerFeedback')"
          :disable="disabled"
          name="customer_feedback"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('customer_feedback', $event)"
        />
        <InputTextarea
          :model-value="form.customer_concerns"
          :label="t('crm.outcome.fields.customerConcerns')"
          :disable="disabled"
          name="customer_concerns"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('customer_concerns', $event)"
        />
      </fieldset>

      <fieldset class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <legend class="mb-2 text-sm font-medium">{{ t('crm.outcome.sections.lessons') }}</legend>
        <InputTextarea
          :model-value="form.went_well"
          :label="t('crm.outcome.fields.wentWell')"
          :disable="disabled"
          name="went_well"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          data-cy="outcome-went-well"
          @update:model-value="set('went_well', $event)"
        />
        <InputTextarea
          :model-value="form.improvements"
          :label="t('crm.outcome.fields.improvements')"
          :disable="disabled"
          name="improvements"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('improvements', $event)"
        />
        <InputTextarea
          :model-value="form.recommendation"
          :label="t('crm.outcome.fields.recommendation')"
          :disable="disabled"
          name="recommendation"
          :rules="`max:${OUTCOME_MAX_TEXT}`"
          rows="2"
          autoresize
          maxrows="6"
          @update:model-value="set('recommendation', $event)"
        />
      </fieldset>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  modelValue: OutcomeReviewInput
  result: OutcomeResult
  // Optional sections behind "Add more detail" (the pop-up).
  collapsible?: boolean
  disabled?: boolean
}>(), {
  collapsible: false,
  disabled: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: OutcomeReviewInput] }>()

const { t } = useI18n()
const { reasonOptions, factorLabel, criterionLabel, ratingOptions } = useOutcomeLabels()

const form = computed(() => props.modelValue)
const isDeal = computed(() => outcomeEntityFor(props.result) === 'deal')
const competitorRequired = computed(() => isCompetitorReason(props.result, form.value.primary_reason))
const otherReasonOptions = computed(() => reasonOptions(props.result).filter(o => o.value !== form.value.primary_reason) as { value: string, label: string }[])

// Open on edit when something optional is already there.
const detailOpen = ref(outcomeOptionalFilled(props.modelValue) > 0)
const toggleDetail = () => { detailOpen.value = !detailOpen.value }

const set = <K extends keyof OutcomeReviewInput>(key: K, value: OutcomeReviewInput[K]) => {
  emit('update:modelValue', { ...form.value, [key]: value })
}
// The main reason can't also be an "other" one.
const setPrimary = (reason: string) => {
  emit('update:modelValue', {
    ...form.value,
    primary_reason: reason,
    other_reasons: form.value.other_reasons.filter(r => r !== reason),
  })
}
const toggle = (key: 'other_reasons' | 'decision_criteria', code: string) => {
  const list = form.value[key]
  set(key, list.includes(code) ? list.filter(c => c !== code) : [...list, code])
}
const setFactor = (factor: string, rating: OutcomeRating | undefined) => {
  const rest = Object.fromEntries(Object.entries(form.value.factors).filter(([key]) => key !== factor)) as Record<string, OutcomeRating>
  set('factors', rating ? { ...rest, [factor]: rating } : rest)
}
</script>
