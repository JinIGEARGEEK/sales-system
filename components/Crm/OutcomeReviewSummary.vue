<template>
  <!-- A saved outcome review, read-only (the Outcome tab's default view):
  the headline (main reason, contributing reasons, what happened) first,
  then only the optional sections that say something, in the order that
  matters for the result. An editor sees which sections are still empty
  and a shortcut to fill them. -->
  <div class="flex flex-col gap-4" data-cy="outcome-summary-view">
    <div class="rounded-lg bg-(--color-light-gray-1) p-3">
      <p class="text-xs text-(--color-gray)">
        {{ t('crm.outcome.fields.primaryReason') }} · {{ dateFormat(review.decision_date) }}
      </p>
      <p class="text-base font-medium" data-cy="outcome-summary-reason">{{ reasonLabel(review.result, review.primary_reason) }}</p>
      <div v-if="review.other_reasons?.length" class="mt-2 flex flex-wrap items-center gap-1.5" data-cy="outcome-summary-other-reasons">
        <span class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.otherReasons') }}:</span>
        <UBadge v-for="reason in review.other_reasons" :key="reason" color="neutral" variant="outline" size="sm">
          {{ reasonLabel(review.result, reason) }}
        </UBadge>
      </div>
      <p class="mt-2 text-sm whitespace-pre-line" data-cy="outcome-summary-text">{{ review.summary }}</p>
      <p v-if="review.deal_value != null" class="mt-2 text-xs text-(--color-gray)" data-cy="outcome-deal-value">
        {{ t('crm.outcome.detail.value', { value: currency(review.deal_value) }) }}
      </p>
    </div>

    <section v-for="section in filledSections" :key="section" :data-cy="`outcome-summary-${section}`">
      <h4 class="mb-2 flex items-center gap-1.5 text-sm font-medium">
        <UIcon :name="OUTCOME_SECTION_ICONS[section]" class="size-4 text-(--color-gray)" />
        {{ sectionTitle(section) }}
      </h4>

      <dl v-if="section === 'competitor'" class="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        <div v-if="review.competitor_name" class="sm:col-span-2">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.competitorName') }}</dt>
          <dd class="flex flex-wrap items-center gap-2">
            {{ review.competitor_name }}
            <UBadge v-if="review.competitor_selected === true" color="error" variant="subtle" size="sm">{{ t('crm.outcome.detail.competitorChosen') }}</UBadge>
            <UBadge v-else-if="review.result === 'won'" color="success" variant="subtle" size="sm">{{ t('crm.outcome.detail.competitorBeaten') }}</UBadge>
          </dd>
        </div>
        <div v-if="review.competitor_advantage">
          <dt class="text-xs text-(--color-gray)">
            {{ t(review.result === 'won' ? 'crm.outcome.fields.competitorWeakness' : 'crm.outcome.fields.competitorAdvantage') }}
          </dt>
          <dd class="whitespace-pre-line">{{ review.competitor_advantage }}</dd>
        </div>
        <div v-if="review.competitor_price_feedback">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.competitorPriceFeedback') }}</dt>
          <dd class="whitespace-pre-line">{{ review.competitor_price_feedback }}</dd>
        </div>
      </dl>

      <!-- Strengths first, then weak spots, so a manager reads the
      pattern at a glance. -->
      <div v-else-if="section === 'factors'" class="flex flex-wrap gap-1.5">
        <UBadge
          v-for="[factor, rating] in ratedFactors"
          :key="factor"
          :color="OUTCOME_RATING_COLORS[rating]"
          :variant="rating === 'not_applicable' ? 'outline' : 'subtle'"
          size="md"
          :data-cy="`outcome-summary-factor-${factor}`"
        >
          {{ factorLabel(factor) }} · {{ ratingLabel(rating) }}
        </UBadge>
      </div>

      <dl v-else-if="section === 'decision'" class="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
        <div v-if="review.decision_maker">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.decisionMaker') }}</dt>
          <dd>{{ review.decision_maker }}</dd>
        </div>
        <div v-if="review.decision_criteria?.length" class="sm:col-span-2">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.decisionCriteria') }}</dt>
          <dd class="mt-1 flex flex-wrap gap-1.5">
            <UBadge v-for="criterion in review.decision_criteria" :key="criterion" color="neutral" variant="outline" size="sm">
              {{ criterionLabel(criterion) }}
            </UBadge>
          </dd>
        </div>
        <div v-if="review.customer_feedback">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.customerFeedback') }}</dt>
          <dd class="whitespace-pre-line">{{ review.customer_feedback }}</dd>
        </div>
        <div v-if="review.customer_concerns">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.customerConcerns') }}</dt>
          <dd class="whitespace-pre-line">{{ review.customer_concerns }}</dd>
        </div>
      </dl>

      <dl v-else-if="section === 'lessons'" class="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <div v-if="review.went_well">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.wentWell') }}</dt>
          <dd class="whitespace-pre-line">{{ review.went_well }}</dd>
        </div>
        <div v-if="review.improvements">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.improvements') }}</dt>
          <dd class="whitespace-pre-line">{{ review.improvements }}</dd>
        </div>
        <div v-if="review.recommendation">
          <dt class="text-xs text-(--color-gray)">{{ t('crm.outcome.fields.recommendation') }}</dt>
          <dd class="whitespace-pre-line">{{ review.recommendation }}</dd>
        </div>
      </dl>
    </section>

    <div
      v-if="canEdit && emptySections.length > 0"
      class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed border-(--color-light-gray-2) px-3 py-2 text-sm"
      data-cy="outcome-summary-nudge"
    >
      <UIcon name="material-symbols:lightbulb-outline" class="size-4 shrink-0 text-(--color-gray)" />
      <span class="min-w-0 flex-1 text-(--color-dark-gray)">
        {{ t('crm.outcome.detail.stillEmpty', { sections: emptySections.map(sectionTitle).join(', ') }) }}
      </span>
      <UButton
        color="primary"
        variant="link"
        size="sm"
        class="px-0"
        :label="t('crm.outcome.detail.addDetail')"
        data-cy="outcome-summary-add-detail"
        @click="emit('edit')"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  review: OutcomeReview
  canEdit: boolean
}>()

const emit = defineEmits<{ edit: [] }>()

const { t } = useI18n()
const { dateFormat, currency } = useFormatter()
const { reasonLabel, factorLabel, ratingLabel, criterionLabel } = useOutcomeLabels()

const sections = computed(() => OUTCOME_DETAIL_SECTIONS[props.review.result])
const input = computed(() => outcomeReviewInputOf(props.review))
const filledSections = computed(() => sections.value.filter(section => outcomeSectionFilled(input.value, section)))
const emptySections = computed(() => sections.value.filter(section => !outcomeSectionFilled(input.value, section)))

const sectionTitle = (section: OutcomeDetailSection) =>
  section === 'competitor' && props.review.result === 'won'
    ? t('crm.outcome.sections.competitorWon')
    : t(`crm.outcome.sections.${section}`)

const ratedFactors = computed(() => Object.entries(props.review.factors ?? {})
  .filter((entry): entry is [string, OutcomeRating] => OUTCOME_RATINGS.includes(entry[1] as OutcomeRating))
  .sort(([a, ra], [b, rb]) => OUTCOME_RATINGS.indexOf(ra) - OUTCOME_RATINGS.indexOf(rb) || OUTCOME_FACTORS.indexOf(a) - OUTCOME_FACTORS.indexOf(b)))
</script>
