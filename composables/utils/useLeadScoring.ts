import { useI18n } from 'vue-i18n'

// Lead Scoring (FR-CRM-006/007): shared metadata and math for the Admin
// scoring settings, the Lead badges/breakdown and the Lead Scoring guide
// (pages/crm/lead-scoring.vue). Mirrors sales-system-api's
// models/lead_scoring.go and internal/scoring: keep them in step.
//
//   Score (0–100) = Fit × w_fit + Behavior × w_behavior + Intent × w_intent + Recency × w_recency
//   Fit/Behavior/Intent part = clamp(round(points ÷ full points × 100), 0, 100)
//   per-occurrence engagement points × (1 − decay%) ^ whole decay periods of age
//   Recency = the first tier whose "within N days" covers the time since the last engagement, else 0

export const LEAD_SCORE_CATEGORIES: LeadScoreCategory[] = ['fit', 'behavior', 'intent', 'recency']

// The categories criteria can belong to (Recency is time-based).
export const LEAD_SCORE_CRITERIA_CATEGORIES: LeadScoreCriteriaCategory[] = ['fit', 'behavior', 'intent']

export const LEAD_SCORE_CATEGORY_ICON: Record<LeadScoreCategory, string> = {
  fit: 'material-symbols:target',
  behavior: 'material-symbols:touch-app-outline',
  intent: 'material-symbols:shopping-cart-outline',
  recency: 'material-symbols:schedule-outline',
}

export const LEAD_SCORE_CATEGORY_COLOR: Record<LeadScoreCategory, 'primary' | 'info' | 'success' | 'warning'> = {
  fit: 'primary',
  behavior: 'info',
  intent: 'success',
  recency: 'warning',
}

// What a criterion's match value is chosen from.
export type LeadScoringMatchKind = 'none' | 'source' | 'status' | 'businessUnit' | 'companySize' | 'companyRevenue' | 'industry' | 'event' | 'text'
// What its threshold means: occurrences (0 = every time), days without
// engagement, or people at the same company.
export type LeadScoringThresholdKind = 'none' | 'occurrences' | 'days' | 'people'

interface LeadScoringFieldSpec {
  categories: LeadScoreCriteriaCategory[] // first = default
  match: LeadScoringMatchKind
  threshold: LeadScoringThresholdKind
  minThreshold?: number
  defaultTrack?: LeadScoreTrack
}

export const LEAD_SCORING_FIELDS: Record<LeadScoringCriterionField, LeadScoringFieldSpec> = {
  source: { categories: ['fit'], match: 'source', threshold: 'none' },
  has_company_name: { categories: ['fit'], match: 'none', threshold: 'none' },
  has_phone: { categories: ['fit'], match: 'none', threshold: 'none' },
  has_email: { categories: ['fit'], match: 'none', threshold: 'none' },
  personal_email: { categories: ['fit'], match: 'none', threshold: 'none' },
  company_industry: { categories: ['fit'], match: 'industry', threshold: 'none' },
  company_size: { categories: ['fit'], match: 'companySize', threshold: 'none' },
  company_revenue: { categories: ['fit'], match: 'companyRevenue', threshold: 'none' },
  business_unit: { categories: ['fit'], match: 'businessUnit', threshold: 'none' },
  job_title: { categories: ['fit'], match: 'text', threshold: 'none' },
  decision_maker: { categories: ['fit'], match: 'none', threshold: 'none' },
  location: { categories: ['fit'], match: 'text', threshold: 'none' },
  budget_identified: { categories: ['fit'], match: 'none', threshold: 'none' },
  activity_call: { categories: ['behavior'], match: 'none', threshold: 'occurrences', defaultTrack: 'sales' },
  activity_email: { categories: ['behavior'], match: 'none', threshold: 'occurrences', defaultTrack: 'sales' },
  activity_meeting: { categories: ['behavior'], match: 'none', threshold: 'occurrences', defaultTrack: 'sales' },
  activity_line: { categories: ['behavior'], match: 'none', threshold: 'occurrences', defaultTrack: 'sales' },
  event: { categories: ['behavior', 'intent'], match: 'event', threshold: 'occurrences' },
  no_activity_days: { categories: ['behavior'], match: 'none', threshold: 'days', minThreshold: 1 },
  status: { categories: ['intent'], match: 'status', threshold: 'none', defaultTrack: 'sales' },
  has_interest_item: { categories: ['intent'], match: 'none', threshold: 'none', defaultTrack: 'sales' },
  company_lead_count: { categories: ['intent'], match: 'none', threshold: 'people', minThreshold: 2, defaultTrack: 'sales' },
  has_tag: { categories: ['intent', 'fit', 'behavior'], match: 'text', threshold: 'none' },
}

export const LEAD_SCORING_FIELD_KEYS = Object.keys(LEAD_SCORING_FIELDS) as LeadScoringCriterionField[]

// Signals a Lead event can record, with their default Marketing/Sales track.
// Negative ones don't count as engagement for Recency.
export const LEAD_EVENT_TYPES: Record<LeadEventType, { track: LeadScoreTrack, negative?: boolean, icon: string }> = {
  email_open: { track: 'marketing', icon: 'material-symbols:drafts-outline' },
  email_click: { track: 'marketing', icon: 'material-symbols:ads-click' },
  website_visit: { track: 'marketing', icon: 'material-symbols:language' },
  case_study_download: { track: 'marketing', icon: 'material-symbols:download' },
  whitepaper_download: { track: 'marketing', icon: 'material-symbols:description-outline' },
  webinar_attended: { track: 'marketing', icon: 'material-symbols:co-present-outline' },
  pricing_page_visit: { track: 'sales', icon: 'material-symbols:sell-outline' },
  demo_request: { track: 'sales', icon: 'material-symbols:slideshow-outline' },
  contact_sales: { track: 'sales', icon: 'material-symbols:support-agent' },
  trial_signup: { track: 'sales', icon: 'material-symbols:rocket-launch-outline' },
  enterprise_plan_view: { track: 'sales', icon: 'material-symbols:corporate-fare' },
  competitor_comparison_view: { track: 'sales', icon: 'material-symbols:compare-arrows' },
  integration_docs_view: { track: 'sales', icon: 'material-symbols:integration-instructions-outline' },
  product_category_search: { track: 'sales', icon: 'material-symbols:search' },
  unsubscribe: { track: 'marketing', negative: true, icon: 'material-symbols:unsubscribe-outline' },
  email_bounced: { track: 'marketing', negative: true, icon: 'material-symbols:mail-off-outline' },
}

export const LEAD_EVENT_TYPE_KEYS = Object.keys(LEAD_EVENT_TYPES) as LeadEventType[]

export const leadScoringDefaultTrack = (field: LeadScoringCriterionField, matchValue: string): LeadScoreTrack =>
  field === 'event'
    ? (LEAD_EVENT_TYPES[matchValue as LeadEventType]?.track ?? '')
    : (LEAD_SCORING_FIELDS[field]?.defaultTrack ?? '')

export const leadScoringCategoryOf = (criterion: Pick<LeadScoringCriterion, 'field' | 'category'>): LeadScoreCriteriaCategory =>
  (criterion.category || LEAD_SCORING_FIELDS[criterion.field]?.categories[0] || 'fit') as LeadScoreCriteriaCategory

// ── Bands ───────────────────────────────────────────────────────────

type BadgeColor = 'neutral' | 'warning' | 'info' | 'success' | 'error' | 'primary'

export const LEAD_SCORE_STAGES: { key: LeadScoreBand, color: BadgeColor }[] = [
  { key: 'cold', color: 'neutral' },
  { key: 'warm', color: 'warning' },
  { key: 'mql', color: 'info' },
  { key: 'sql', color: 'success' },
  { key: 'hot', color: 'error' },
]

export const LEAD_SCORE_GRADES: { key: LeadScoreBand, color: BadgeColor }[] = [
  { key: 'd', color: 'neutral' },
  { key: 'c', color: 'warning' },
  { key: 'b', color: 'info' },
  { key: 'a', color: 'success' },
]

export const leadScoreBandColor = (band: string): BadgeColor =>
  [...LEAD_SCORE_STAGES, ...LEAD_SCORE_GRADES].find(b => b.key === band)?.color ?? 'neutral'

// A glanceable "temperature" for a band chip (Kanban cards): cold → snowflake,
// warm → sun, hot → flame; the qualified stages and A–D grades share a gauge.
const LEAD_SCORE_BAND_ICONS: Partial<Record<LeadScoreBand, string>> = {
  cold: 'material-symbols:ac-unit',
  warm: 'material-symbols:wb-sunny-outline',
  hot: 'material-symbols:local-fire-department-outline',
}
export const leadScoreBandIcon = (band: string): string =>
  LEAD_SCORE_BAND_ICONS[band as LeadScoreBand] ?? 'material-symbols:speed-outline'

// Lower bounds of each band, lowest band first (its bound is 0).
export const leadScoreBandRanges = (model: Pick<LeadScoringModel, 'band_style' | 'stage_thresholds' | 'grade_thresholds'>) => {
  const bounds = model.band_style === 'grades'
    ? [0, model.grade_thresholds.c, model.grade_thresholds.b, model.grade_thresholds.a]
    : [0, model.stage_thresholds.warm, model.stage_thresholds.mql, model.stage_thresholds.sql, model.stage_thresholds.hot]
  const bands = model.band_style === 'grades' ? LEAD_SCORE_GRADES : LEAD_SCORE_STAGES
  return bands.map((band, i) => ({ ...band, min: bounds[i] ?? 0, max: i + 1 < bounds.length ? (bounds[i + 1] ?? 101) - 1 : 100 }))
}

export const leadScoreBandFor = (model: Pick<LeadScoringModel, 'band_style' | 'stage_thresholds' | 'grade_thresholds'>, total: number): LeadScoreBand =>
  [...leadScoreBandRanges(model)].reverse().find(range => total >= range.min)?.key ?? 'cold'

// ── Math (mirrors internal/scoring) ─────────────────────────────────

export const leadPartScore = (points: number, fullPoints: number): number =>
  fullPoints > 0 ? Math.min(Math.max(Math.round(points / fullPoints * 100), 0), 100) : 0

export const leadRecencyScore = (tiers: LeadRecencyTier[], daysSince: number): number => {
  const sorted = [...tiers].sort((a, b) => a.within_days - b.within_days)
  return sorted.find(tier => Math.max(0, daysSince) <= tier.within_days)?.score ?? 0
}

export const leadDecayFactor = (ageDays: number, percent: number, periodDays: number): number =>
  percent > 0 && periodDays > 0 && ageDays > 0 ? (1 - percent / 100) ** Math.floor(ageDays / periodDays) : 1

// The weighted total from four 0–100 part scores (unrounded, like the API's score_exact).
export const leadWeightedTotal = (weights: LeadScoreWeights, parts: Record<LeadScoreCategory, number>): number =>
  Math.round(LEAD_SCORE_CATEGORIES.reduce((sum, c) => sum + parts[c] * weights[c] / 100, 0) * 100) / 100

// ── Presets ─────────────────────────────────────────────────────────

// B2B: the RevOps benchmark (40/35/15/10). SME: the simpler demographic +
// engagement model (50/50) for teams without intent data, with A–D grades.
export const LEAD_SCORING_PRESETS: Record<'b2b' | 'sme', Omit<LeadScoringModelUpdatePayload, 'recency_tiers' | 'stage_thresholds' | 'grade_thresholds'> & { band_style: LeadScoreBandStyle }> = {
  b2b: {
    weights: { fit: 40, behavior: 35, intent: 15, recency: 10 },
    full_points: { fit: 75, behavior: 100, intent: 60 },
    decay_percent: 10,
    decay_period_days: 30,
    band_style: 'stages',
  },
  sme: {
    weights: { fit: 50, behavior: 50, intent: 0, recency: 0 },
    full_points: { fit: 50, behavior: 100, intent: 60 },
    decay_percent: 10,
    decay_period_days: 30,
    band_style: 'grades',
  },
}

export const DEFAULT_LEAD_SCORING_MODEL: LeadScoringModel = {
  weights: { fit: 40, behavior: 35, intent: 15, recency: 10 },
  full_points: { fit: 75, behavior: 100, intent: 60 },
  recency_tiers: [{ within_days: 1, score: 100 }, { within_days: 7, score: 75 }, { within_days: 30, score: 50 }, { within_days: 60, score: 25 }],
  decay_percent: 10,
  decay_period_days: 30,
  band_style: 'stages',
  stage_thresholds: { warm: 30, mql: 50, sql: 70, hot: 85 },
  grade_thresholds: { c: 40, b: 60, a: 80 },
  criteria: [],
  event_types: [],
}

// ── Lead display ────────────────────────────────────────────────────

// The badge for a Lead's score: "72 · SQL" in its band's colour. Falls back to
// the older classification for an API build without bands.
export const useLeadScoreBadge = () => {
  const { t } = useI18n()
  return (lead: Pick<Lead, 'score' | 'classification'> & Partial<Pick<Lead, 'score_band'>>) => {
    // `label` is the one-string form (tables); `name`/`icon`/`score` let a
    // card show the band in words first and the number as a quieter extra.
    const band = lead.score_band
    const score = lead.score
    if (band) {
      const name = t(`leadScoring.bands.${band}.name`)
      return { label: `${score} · ${name}`, name, score, icon: leadScoreBandIcon(band), color: leadScoreBandColor(band) }
    }
    if (lead.classification === 'mql') return { label: `${score} · MQL`, name: 'MQL', score, icon: leadScoreBandIcon('mql'), color: 'info' as BadgeColor }
    if (lead.classification === 'sql') return { label: `${score} · SQL`, name: 'SQL', score, icon: leadScoreBandIcon('sql'), color: 'success' as BadgeColor }
    return { label: String(score), name: '', score, icon: leadScoreBandIcon(''), color: 'neutral' as BadgeColor }
  }
}

// Human-readable text for a criterion ("Source is Referral", "Requested demo
//; every time", "No activity for 30+ days", …) and event-type names.
export const useLeadScoringLabels = () => {
  const { t } = useI18n()
  const eventLabel = (type: string) => (type in LEAD_EVENT_TYPES ? t(`leadScoring.events.${type}`) : type)
  const criterionRuleLabel = (c: Pick<LeadScoringCriterion, 'field' | 'match_value' | 'threshold'>) => {
    const spec = LEAD_SCORING_FIELDS[c.field]
    if (!spec) return c.field
    const subject = t(`leadScoring.fields.${c.field}`, { value: c.field === 'event' ? eventLabel(c.match_value) : c.match_value })
    switch (spec.threshold) {
      case 'occurrences':
        return c.threshold >= 1
          ? t('leadScoring.rule.atLeast', { subject, count: c.threshold })
          : t('leadScoring.rule.eachTime', { subject })
      case 'days':
        return t('leadScoring.rule.days', { days: c.threshold })
      case 'people':
        return t('leadScoring.rule.people', { count: c.threshold })
    }
    return subject
  }
  return { eventLabel, criterionRuleLabel }
}
