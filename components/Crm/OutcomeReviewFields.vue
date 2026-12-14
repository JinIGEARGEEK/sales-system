<template>
  <!-- The Deal Outcome Factors form body, inside the caller's vee-validate
  <Form>: the pop-up on a move to Won/Lost/Qualified/Disqualified
  (CrmOutcomeReviewModal) and the Outcome tab's edit mode (CrmOutcomeTab).
  Built to be done in seconds at the moment of closing: the main reason is
  one tap on a chip, "also played a part" chips follow it, then a short
  "what happened" with the decision date beside it. Required: main reason,
  decision date, what happened, and the competitor when a deal was lost to
  one. The rest is optional and, with `collapsible`, sits behind "Add more
  detail" (open when any of it is filled), its sections ordered by what
  matters most for the result (OUTCOME_DETAIL_SECTIONS). Deal-only sections
  (factors, competitor) are left out for a Lead. -->
  <div class="flex flex-col gap-4" data-cy="outcome-fields">
    <InputFormField
      :model-value="form.primary_reason"
      :label="t('crm.outcome.fields.primaryReason')"
      name="primary_reason"
      rules="required"
      data-cy="outcome-primary-reason"
      @update:model-value="setPrimary(String($event ?? ''))"
    >
      <template #default="{ errors, fieldId, errorId }">
        <div
          :id="fieldId"
          role="group"
          :aria-label="t('crm.outcome.fields.primaryReason')"
          :aria-invalid="errors.length > 0"
          :aria-describedby="errors.length ? errorId : undefined"
          class="flex flex-wrap gap-1.5"
          data-cy="outcome-primary-reason"
        >
          <UButton
            v-for="option in primaryOptions"
            :key="option.value"
            size="sm"
            :color="form.primary_reason === option.value ? 'primary' : 'neutral'"
            :variant="form.primary_reason === option.value ? 'solid' : 'outline'"
            :icon="form.primary_reason === option.value ? 'material-symbols:check' : undefined"
            :aria-pressed="form.primary_reason === option.value"
            :disabled="disabled"
            class="rounded-full"
            :label="option.label"
            :data-cy="`outcome-reason-${option.value}`"
            @click="setPrimary(option.value)"
          />
        </div>
      </template>
    </InputFormField>

    <!-- Contributing reasons: one tap each, shown once the main one is
    picked so the first look stays a single question. -->
    <fieldset v-if="form.primary_reason" class="flex flex-col gap-1.5" data-cy="outcome-other-reasons-group">
      <legend class="mb-1.5 text-sm">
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

    <InputText
      v-if="competitorRequired"
      :model-value="form.competitor_name"
      :label="t('crm.outcome.fields.competitorWonName')"
      :placeholder="t('crm.outcome.fields.competitorNamePlaceholder')"
      :disable="disabled"
      name="competitor_name"
      :rules="`required|max:${OUTCOME_MAX_NAME}`"
      data-cy="outcome-competitor-name"
      @update:model-value="set('competitor_name', String($event ?? ''))"
    />

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
      <InputTextarea
        :model-value="form.summary"
        :label="t('crm.outcome.fields.summary')"
        :placeholder="t(`crm.outcome.fields.summaryPlaceholders.${result}`)"
        :disable="disabled"
        name="summary"
        :rules="`required|max:${OUTCOME_MAX_TEXT}`"
        rows="2"
        maxrows="6"
        autoresize
        data-cy="outcome-summary"
        @update:model-value="set('summary', $event)"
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
    </div>

    <UButton
      v-if="collapsible"
      color="neutral"
      variant="link"
      class="self-start px-0"
      :icon="detailOpen ? 'material-symbols:expand-less' : 'material-symbols:expand-more'"
      :aria-expanded="detailOpen"
      aria-controls="outcome-more-detail"
      data-cy="outcome-more-detail-toggle"
      @click="toggleDetail"
    >
      {{ t('crm.outcome.modal.moreDetail') }}
      <UBadge v-if="detailFilled > 0" color="primary" variant="subtle" size="sm" data-cy="outcome-more-detail-count">
        {{ t('crm.outcome.modal.filled', { count: detailFilled }) }}
      </UBadge>
    </UButton>

    <div v-show="!collapsible || detailOpen" id="outcome-more-detail" class="flex flex-col gap-5">
      <p v-if="collapsible" class="-mt-2 text-xs text-(--color-gray)">{{ t('crm.outcome.modal.moreDetailHint') }}</p>

      <template v-for="section in sections" :key="section">
        <fieldset v-if="section === 'competitor'" class="grid grid-cols-1 gap-3 sm:grid-cols-2" data-cy="outcome-competitor-section">
          <legend class="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <UIcon :name="OUTCOME_SECTION_ICONS.competitor" class="size-4 text-(--color-gray)" />
            {{ t(result === 'won' ? 'crm.outcome.sections.competitorWon' : 'crm.outcome.sections.competitor') }}
          </legend>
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
          <!-- Lost to a competitor already says they were chosen, and a win
          says they weren't: only ask on any other loss. -->
          <UCheckbox
            v-if="result === 'lost' && !competitorRequired"
            class="self-end pb-2"
            :model-value="form.competitor_selected === true"
            :label="t('crm.outcome.fields.competitorSelected')"
            :disabled="disabled"
            data-cy="outcome-competitor-selected"
            @update:model-value="set('competitor_selected', $event === true ? true : (form.competitor_name ? false : null))"
          />
          <InputTextarea
            :class="{ 'sm:col-start-1': competitorRequired || result !== 'lost' }"
            :model-value="form.competitor_advantage"
            :label="t(result === 'won' ? 'crm.outcome.fields.competitorWeakness' : 'crm.outcome.fields.competitorAdvantage')"
            :placeholder="t(result === 'won' ? 'crm.outcome.fields.competitorWeaknessPlaceholder' : 'crm.outcome.fields.competitorAdvantagePlaceholder')"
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
            :placeholder="t('crm.outcome.fields.competitorPriceFeedbackPlaceholder')"
            :disable="disabled"
            name="competitor_price_feedback"
            :rules="`max:${OUTCOME_MAX_TEXT}`"
            rows="2"
            autoresize
            maxrows="6"
            @update:model-value="set('competitor_price_feedback', $event)"
          />
        </fieldset>

        <fieldset v-else-if="section === 'factors'" class="flex flex-col gap-2" data-cy="outcome-factors">
          <legend class="flex items-center gap-1.5 text-sm font-medium">
            <UIcon :name="OUTCOME_SECTION_ICONS.factors" class="size-4 text-(--color-gray)" />
            {{ t('crm.outcome.sections.factors') }}
          </legend>
          <p class="-mt-1 text-xs text-(--color-gray)">{{ t('crm.outcome.sections.factorsHint') }}</p>
          <div class="grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-2">
            <div v-for="factor in OUTCOME_FACTORS" :key="factor" class="flex min-w-0 flex-col gap-1" :data-cy="`outcome-factor-${factor}`">
              <span :id="`outcome-factor-label-${factor}`" class="text-sm">{{ factorLabel(factor) }}</span>
              <UButtonGroup size="xs" role="group" :aria-labelledby="`outcome-factor-label-${factor}`" class="flex-wrap">
                <UButton
                  v-for="rating in OUTCOME_RATINGS"
                  :key="rating"
                  :color="form.factors[factor] === rating ? OUTCOME_RATING_COLORS[rating] : 'neutral'"
                  :variant="form.factors[factor] === rating ? 'solid' : 'outline'"
                  :aria-pressed="form.factors[factor] === rating"
                  :disabled="disabled"
                  :label="ratingLabel(rating)"
                  :data-cy="`outcome-factor-${factor}-${rating}`"
                  @click="setFactor(factor, form.factors[factor] === rating ? undefined : rating)"
                />
              </UButtonGroup>
            </div>
          </div>
        </fieldset>

        <fieldset v-else-if="section === 'decision'" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <legend class="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <UIcon :name="OUTCOME_SECTION_ICONS.decision" class="size-4 text-(--color-gray)" />
            {{ t('crm.outcome.sections.decision') }}
          </legend>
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
            :placeholder="t('crm.outcome.fields.customerFeedbackPlaceholder')"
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
            :placeholder="t('crm.outcome.fields.customerConcernsPlaceholder')"
            :disable="disabled"
            name="customer_concerns"
            :rules="`max:${OUTCOME_MAX_TEXT}`"
            rows="2"
            autoresize
            maxrows="6"
            @update:model-value="set('customer_concerns', $event)"
          />
        </fieldset>

        <fieldset v-else-if="section === 'lessons'" class="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <legend class="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <UIcon :name="OUTCOME_SECTION_ICONS.lessons" class="size-4 text-(--color-gray)" />
            {{ t('crm.outcome.sections.lessons') }}
          </legend>
          <InputTextarea
            :model-value="form.went_well"
            :label="t('crm.outcome.fields.wentWell')"
            :placeholder="t('crm.outcome.fields.wentWellPlaceholder')"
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
            :placeholder="t('crm.outcome.fields.improvementsPlaceholder')"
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
            :placeholder="t('crm.outcome.fields.recommendationPlaceholder')"
            :disable="disabled"
            name="recommendation"
            :rules="`max:${OUTCOME_MAX_TEXT}`"
            rows="2"
            autoresize
            maxrows="6"
            @update:model-value="set('recommendation', $event)"
          />
        </fieldset>
      </template>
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
const { reasonOptions, factorLabel, criterionLabel, ratingLabel } = useOutcomeLabels()

const form = computed(() => props.modelValue)
const sections = computed(() => OUTCOME_DETAIL_SECTIONS[props.result])
const competitorRequired = computed(() => isCompetitorReason(props.result, form.value.primary_reason))
const primaryOptions = computed(() => reasonOptions(props.result) as { value: string, label: string }[])
const otherReasonOptions = computed(() => primaryOptions.value.filter(o => o.value !== form.value.primary_reason))
// Other reasons are asked up front now, so they don't count as "more detail".
const detailFilled = computed(() => outcomeOptionalFilled(form.value) - (form.value.other_reasons.length > 0 ? 1 : 0))

// Open on edit when something optional is already there.
const detailOpen = ref(detailFilled.value > 0)
const toggleDetail = () => { detailOpen.value = !detailOpen.value }

const set = <K extends keyof OutcomeReviewInput>(key: K, value: OutcomeReviewInput[K]) => {
  emit('update:modelValue', { ...form.value, [key]: value })
}
// The main reason can't also be an "other" one.
const setPrimary = (reason: string) => {
  if (props.disabled) return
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
