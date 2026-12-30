import { useI18n } from 'vue-i18n'
import { LEAD_DISQUALIFY_REASONS } from './useLeadDisqualifyReasons'

// Deal Outcome Factors: why a Deal was Won/Lost, why a Lead was
// Qualified/Disqualified. The code lists mirror sales-system-api's
// models (outcome reviews); tests/contracts/apiRules.nuxt.spec.ts checks
// them against contracts/api-rules.json (`outcomes`), so change both
// together. Labels live in crm.outcome.* (lead disqualify reasons keep
// theirs in crm.leads.disqualify.reasons).

export const OUTCOME_REASONS: Readonly<Record<OutcomeResult, readonly string[]>> = {
  won: [
    'competitive_pricing', 'strong_proposal', 'better_service_scope', 'longer_maintenance',
    'technical_expertise', 'strong_relationship', 'fast_response', 'existing_customer',
    'brand_trust', 'fast_delivery', 'product_fit', 'other',
  ],
  lost: [
    'price_too_high', 'competitor_pricing', 'competitor_relationship', 'service_scope_gap',
    'technical_limitation', 'maintenance_term_issue', 'slow_response', 'delivery_timeline',
    'budget_constraints', 'project_cancelled', 'internal_decision', 'product_mismatch', 'other',
  ],
  qualified: [
    'budget_confirmed', 'clear_need', 'decision_maker_engaged', 'timeline_confirmed',
    'good_fit', 'strong_interest', 'existing_customer', 'referral', 'other',
  ],
  disqualified: LEAD_DISQUALIFY_REASONS,
}

// A Lost review's main reason → the Deal's lost_reason, so the older
// lost_reason readers (Overview panel, CSV) still say something sensible.
// The API derives the same when a review comes with the move.
export const OUTCOME_LOST_REASON_MAP: Readonly<Record<string, LostReason>> = {
  price_too_high: 'price',
  competitor_pricing: 'competitor',
  competitor_relationship: 'competitor',
  service_scope_gap: 'other',
  technical_limitation: 'other',
  maintenance_term_issue: 'other',
  slow_response: 'other',
  delivery_timeline: 'timing',
  budget_constraints: 'no_budget',
  project_cancelled: 'timing',
  internal_decision: 'other',
  product_mismatch: 'other',
  other: 'other',
}

// Lost to a competitor: the competitor's name is then required.
export const OUTCOME_COMPETITOR_REASONS: readonly string[] = ['competitor_pricing', 'competitor_relationship']

// Reasons the Pricing Analysis counts as "due to pricing".
export const OUTCOME_PRICING_REASONS: Readonly<{ won: readonly string[], lost: readonly string[] }> = {
  won: ['competitive_pricing'],
  lost: ['price_too_high', 'competitor_pricing'],
}

export const OUTCOME_FACTORS: readonly string[] = [
  'pricing', 'proposal_quality', 'service_offering', 'maintenance_period', 'technical_capability',
  'relationship', 'brand_reputation', 'response_time', 'delivery_timeline', 'product_fit',
]
export const OUTCOME_RATINGS: readonly OutcomeRating[] = ['excellent', 'good', 'neutral', 'poor', 'not_applicable']
export const OUTCOME_DECISION_CRITERIA: readonly string[] = [
  'price', 'features', 'technical_capability', 'experience', 'support_quality',
  'maintenance_terms', 'delivery_timeline', 'relationship', 'brand_reputation', 'compliance', 'other',
]
export const OUTCOME_NOTE_TYPES: readonly string[] = [
  'customer_feedback', 'competitor_insight', 'follow_up', 'upsell', 'cross_sell',
  'market_intelligence', 'pricing_insight', 'service_feedback', 'reopen_opportunity', 'other',
]
// Rating → badge/button colour: green for strengths, red for weaknesses.
export const OUTCOME_RATING_COLORS: Readonly<Record<OutcomeRating, 'success' | 'info' | 'neutral' | 'error'>> = {
  excellent: 'success',
  good: 'info',
  neutral: 'neutral',
  poor: 'error',
  not_applicable: 'neutral',
}

// The optional sections of a review, most useful first for each result:
// a loss is mostly about the competitor and where we fell short, a win
// about what to repeat. A Lead's review has no factors or competitor.
export type OutcomeDetailSection = 'competitor' | 'factors' | 'decision' | 'lessons'
export const OUTCOME_DETAIL_SECTIONS: Readonly<Record<OutcomeResult, readonly OutcomeDetailSection[]>> = {
  lost: ['competitor', 'factors', 'lessons', 'decision'],
  won: ['lessons', 'factors', 'decision', 'competitor'],
  qualified: ['decision', 'lessons'],
  disqualified: ['decision', 'lessons'],
}

export const OUTCOME_SECTION_ICONS: Readonly<Record<OutcomeDetailSection, string>> = {
  competitor: 'material-symbols:swords-outline',
  factors: 'material-symbols:tune',
  decision: 'material-symbols:how-to-vote-outline',
  lessons: 'material-symbols:lightbulb-outline',
}

// Whether a review (or its form) says anything in one optional section.
export const outcomeSectionFilled = (review: OutcomeReviewInput, section: OutcomeDetailSection): boolean => {
  switch (section) {
    case 'competitor': return !!(review.competitor_name || review.competitor_advantage || review.competitor_price_feedback)
    case 'factors': return Object.keys(review.factors ?? {}).length > 0
    case 'decision': return !!(review.decision_maker || review.decision_criteria?.length || review.customer_feedback || review.customer_concerns)
    case 'lessons': return !!(review.went_well || review.improvements || review.recommendation)
  }
}

export const OUTCOME_MAX_OTHER_REASONS = 5
export const OUTCOME_MAX_TEXT = 2000
export const OUTCOME_MAX_NAME = 200

export const outcomeEntityFor = (result: OutcomeResult): OutcomeEntity =>
  result === 'won' || result === 'lost' ? 'deal' : 'lead'

export const isCompetitorReason = (result: OutcomeResult, reason: string | null | undefined) =>
  result === 'lost' && !!reason && OUTCOME_COMPETITOR_REASONS.includes(reason)

export const lostReasonForOutcome = (primaryReason: string): LostReason =>
  OUTCOME_LOST_REASON_MAP[primaryReason] ?? 'other'

// Lost for a reason that passes with time (timing, no budget now): the
// pop-up offers a reminder to check back.
export const CHECK_BACK_MONTHS = 3
export const isCheckBackLoss = (result: OutcomeResult, reason: string | null | undefined): boolean =>
  result === 'lost' && !!reason && ['timing', 'no_budget'].includes(lostReasonForOutcome(reason))

// The result a Deal's current status stands for (null while open).
export const dealOutcomeResult = (status: DealStatus | null | undefined): OutcomeResult | null =>
  status === 'won' || status === 'lost' ? status : null

// A blank form, decided today (local day, never the UTC one).
export const emptyOutcomeReview = (today: string): OutcomeReviewInput => ({
  primary_reason: '',
  other_reasons: [],
  decision_date: today,
  summary: '',
  factors: {},
  competitor_name: '',
  competitor_selected: null,
  competitor_advantage: '',
  competitor_price_feedback: '',
  decision_maker: '',
  decision_criteria: [],
  customer_feedback: '',
  customer_concerns: '',
  went_well: '',
  improvements: '',
  recommendation: '',
})

// The editable fields of a saved review, for its edit form.
export const outcomeReviewInputOf = (review: OutcomeReview): OutcomeReviewInput => ({
  primary_reason: review.primary_reason,
  other_reasons: [...(review.other_reasons ?? [])],
  decision_date: toDateOnly(review.decision_date) ?? '',
  summary: review.summary ?? '',
  factors: { ...(review.factors ?? {}) },
  competitor_name: review.competitor_name ?? '',
  competitor_selected: review.competitor_selected ?? null,
  competitor_advantage: review.competitor_advantage ?? '',
  competitor_price_feedback: review.competitor_price_feedback ?? '',
  decision_maker: review.decision_maker ?? '',
  decision_criteria: [...(review.decision_criteria ?? [])],
  customer_feedback: review.customer_feedback ?? '',
  customer_concerns: review.customer_concerns ?? '',
  went_well: review.went_well ?? '',
  improvements: review.improvements ?? '',
  recommendation: review.recommendation ?? '',
})

// Whether the customer picked the competitor, as far as the form can tell:
// lost to a competitor says yes, a win says no (whoever was named lost),
// otherwise what the rep ticked. null when no competitor is involved.
const competitorSelectedFor = (form: OutcomeReviewInput, result: OutcomeResult): boolean | null => {
  if (isCompetitorReason(result, form.primary_reason)) return true
  if (result === 'won') return form.competitor_name.trim() ? false : null
  return form.competitor_selected
}

// What goes over the wire: trimmed text, other reasons without the main
// one (and only codes valid for the result), factor keys without a rating
// dropped, and the deal-only sections emptied on a lead review.
export const outcomeReviewPayload = (form: OutcomeReviewInput, result: OutcomeResult): OutcomeReviewInput => {
  const reasons = OUTCOME_REASONS[result]
  const isDeal = outcomeEntityFor(result) === 'deal'
  const factors: Record<string, OutcomeRating> = {}
  if (isDeal) {
    for (const key of OUTCOME_FACTORS) {
      const rating = form.factors[key]
      if (rating && OUTCOME_RATINGS.includes(rating)) factors[key] = rating
    }
  }
  return {
    primary_reason: form.primary_reason,
    other_reasons: [...new Set(form.other_reasons)]
      .filter(reason => reason !== form.primary_reason && reasons.includes(reason))
      .slice(0, OUTCOME_MAX_OTHER_REASONS),
    decision_date: form.decision_date,
    summary: form.summary.trim(),
    factors,
    competitor_name: isDeal ? form.competitor_name.trim() : '',
    competitor_selected: isDeal ? competitorSelectedFor(form, result) : null,
    competitor_advantage: isDeal ? form.competitor_advantage.trim() : '',
    competitor_price_feedback: isDeal ? form.competitor_price_feedback.trim() : '',
    decision_maker: form.decision_maker.trim(),
    decision_criteria: [...new Set(form.decision_criteria)].filter(c => OUTCOME_DECISION_CRITERIA.includes(c)),
    customer_feedback: form.customer_feedback.trim(),
    customer_concerns: form.customer_concerns.trim(),
    went_well: form.went_well.trim(),
    improvements: form.improvements.trim(),
    recommendation: form.recommendation.trim(),
  }
}

// How many optional fields carry something: opens "Add more detail" when
// editing a review that has any.
export const outcomeOptionalFilled = (form: OutcomeReviewInput) => [
  form.other_reasons.length > 0,
  Object.keys(form.factors).length > 0,
  form.competitor_name, form.competitor_advantage, form.competitor_price_feedback,
  form.competitor_selected !== null,
  form.decision_maker, form.decision_criteria.length > 0,
  form.customer_feedback, form.customer_concerns,
  form.went_well, form.improvements, form.recommendation,
].filter(Boolean).length

// Labels, in the UI language. Unknown codes (a newer API) show as
// themselves rather than blank.
export const useOutcomeLabels = () => {
  const { t, te } = useI18n()

  const keyed = (key: string, code: string) => (te(key) ? t(key) : code)

  const reasonLabel = (result: OutcomeResult, code: string | null | undefined): string => {
    if (!code) return ''
    if (code === 'unreviewed') return t('crm.outcome.reasons.unreviewed')
    if (code.startsWith('legacy_')) {
      const lost = code.slice('legacy_'.length)
      return t('crm.outcome.reasons.legacy', { reason: keyed(`crm.outcome.reasons.legacyReasons.${lost}`, lost) })
    }
    if (result === 'disqualified') return keyed(`crm.leads.disqualify.reasons.${code}`, code)
    return keyed(`crm.outcome.reasons.${result}.${code}`, code)
  }

  const reasonOptions = (result: OutcomeResult): Select[] =>
    OUTCOME_REASONS[result].map(value => ({ value, label: reasonLabel(result, value) }))

  return {
    reasonLabel,
    reasonOptions,
    resultLabel: (result: OutcomeResult) => t(`crm.outcome.results.${result}`),
    factorLabel: (code: string) => keyed(`crm.outcome.factors.${code}`, code),
    ratingLabel: (code: string) => keyed(`crm.outcome.ratings.${code}`, code),
    criterionLabel: (code: string) => keyed(`crm.outcome.criteria.${code}`, code),
    noteTypeLabel: (code: string) => keyed(`crm.outcome.noteTypes.${code}`, code),
    ratingOptions: computed<Select[]>(() => OUTCOME_RATINGS.map(value => ({ value, label: t(`crm.outcome.ratings.${value}`) }))),
  }
}
