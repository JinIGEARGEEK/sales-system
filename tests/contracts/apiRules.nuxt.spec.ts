import { describe, expect, it } from 'vitest'
import rules from '~/contracts/api-rules.json'
import enCampaigns from '~/locales/crm/campaigns/en'
import thCampaigns from '~/locales/crm/campaigns/th'
import { CAMPAIGN_MAX_TARGETS, CAMPAIGN_MAX_TARGETS_RANGE, CAMPAIGN_TYPES } from '~/composables/utils/useCampaignTargeting'
import { VAT_PERCENT } from '~/composables/utils/useMoney'
import { MAX_ATTACHMENT_SIZE, MAX_FILES_PER_UPLOAD } from '~/constants/ui'
import enLeads from '~/locales/crm/leads/en'
import thLeads from '~/locales/crm/leads/th'
import { LEAD_DISQUALIFY_REASONS } from '~/composables/utils/useLeadDisqualifyReasons'
import {
  OUTCOME_COMPETITOR_REASONS,
  OUTCOME_DECISION_CRITERIA,
  OUTCOME_FACTORS,
  OUTCOME_LOST_REASON_MAP,
  OUTCOME_MAX_NAME,
  OUTCOME_MAX_OTHER_REASONS,
  OUTCOME_MAX_TEXT,
  OUTCOME_NOTE_TYPES,
  OUTCOME_PRICING_REASONS,
  OUTCOME_RATINGS,
  OUTCOME_REASONS,
} from '~/composables/utils/useOutcomeFactors'
import enOutcome from '~/locales/crm/outcome/en'
import thOutcome from '~/locales/crm/outcome/th'
import { QUOTE_STATUS_TRANSITIONS, allowedQuoteStatuses, isQuoteLocked } from '~/composables/utils/useQuoteLifecycle'
import {
  AD_CAMPAIGN_ROLES,
  MARKETING_CONTENT_ROLES,
  MARKETING_ROLES,
  PRODUCT_CATALOG_ROLES,
  PROJECT_CLOSE_ROLES,
  PROJECT_FIELD_LIMITED_ROLES,
  SALES_PIPELINE_ROLES,
  TASK_ASSIGNEE_ROLES,
  USER_ROLES,
} from '~/constants/roles'
import {
  CONTENT_FORMATS,
  CONTENT_LIMITS,
  CONTENT_SOURCES,
  CONTENT_STAGES,
  CONTENT_STAGE_MOVES,
  DEFAULT_CONTENT_CHANNELS,
  DEFAULT_CONTENT_STAGE_DAYS,
  SOCIAL_CHANNELS,
} from '~/composables/utils/useContentWorkflow'
import { MARKETING_RESULT_RULES, TREND_DECISIONS } from '~/composables/utils/useMarketingResults'
import { CONTENT_LINK } from '~/composables/utils/useTrackedLink'
import enMarketing from '~/locales/marketing/en'
import thMarketing from '~/locales/marketing/th'
import enScoping from '~/locales/scoping/en'
import thScoping from '~/locales/scoping/th'
import {
  DEFAULT_LEAD_SCORING_MODEL,
  LEAD_EVENT_TYPES,
  LEAD_SCORE_CATEGORIES,
  LEAD_SCORE_GRADES,
  LEAD_SCORE_STAGES,
  LEAD_SCORING_FIELDS,
} from '~/composables/utils/useLeadScoring'

// contracts/api-rules.json is sales-system-api's generated rules contract
// (`pnpm rules:sync` refreshes it, see README). The frontend hand-mirrors
// these rules; each test here fails when a mirror drifts from the API, so
// "change both together" is checked instead of remembered. When one fails
// after a sync, fix the mirror (or, if the API is wrong, the API), never the
// JSON by hand.

const sorted = <T>(list: readonly T[]) => [...list].sort()

describe('API rules contract', () => {
  it('is a contract version this spec understands', () => {
    expect(rules.version).toBe(1)
  })

  describe('money and uploads', () => {
    it('VAT_PERCENT', () => {
      expect(VAT_PERCENT).toBe(rules.vat_percent)
    })

    it('MAX_ATTACHMENT_SIZE and MAX_FILES_PER_UPLOAD', () => {
      expect(MAX_ATTACHMENT_SIZE).toBe(rules.uploads.max_file_bytes)
      expect(MAX_FILES_PER_UPLOAD).toBe(rules.uploads.max_files_per_upload)
    })
  })

  describe('campaigns', () => {
    it('offers exactly the API\'s current campaign types, in its order', () => {
      expect(CAMPAIGN_TYPES).toEqual(rules.campaigns.types)
    })

    it('never offers a retired type, but still labels it for older campaigns', () => {
      for (const type of rules.campaigns.retired_types) {
        expect(CAMPAIGN_TYPES).not.toContain(type)
        expect(enCampaigns.index.type).toHaveProperty(type)
        expect(thCampaigns.index.type).toHaveProperty(type)
      }
    })

    it('labels every current type in both languages', () => {
      for (const type of rules.campaigns.types) {
        expect(enCampaigns.index.type).toHaveProperty(type)
        expect(thCampaigns.index.type).toHaveProperty(type)
      }
    })

    it('run size limit: default and the Admin-settable range', () => {
      expect(CAMPAIGN_MAX_TARGETS).toBe(rules.campaigns.max_targets.default)
      expect(CAMPAIGN_MAX_TARGETS_RANGE).toEqual({ min: rules.campaigns.max_targets.min, max: rules.campaigns.max_targets.max })
    })
  })

  describe('quotes', () => {
    it('knows every stored status', () => {
      expect(sorted(Object.keys(QUOTE_STATUS_TRANSITIONS))).toEqual(sorted(rules.quotes.statuses))
    })

    it('allows the same status moves', () => {
      for (const status of rules.quotes.statuses) {
        const apiMoves = rules.quotes.transitions[status as keyof typeof rules.quotes.transitions]
        expect(sorted(QUOTE_STATUS_TRANSITIONS[status as keyof typeof QUOTE_STATUS_TRANSITIONS]), status).toEqual(sorted(apiMoves))
      }
    })

    it('offers an expired quote only the API\'s expired moves', () => {
      // allowedQuoteStatuses lists the quote's own (stored) status first.
      const [own, ...moves] = allowedQuoteStatuses('expired')
      expect(own).toBe('sent')
      expect(sorted(moves)).toEqual(sorted(rules.quotes.expired_transitions))
    })

    it('locks exactly the API\'s locked statuses', () => {
      for (const status of rules.quotes.statuses) {
        expect(isQuoteLocked(status as QuoteStatus), status).toBe(rules.quotes.locked_statuses.includes(status))
      }
    })
  })

  describe('roles', () => {
    it.each([
      ['all', USER_ROLES],
      ['sales_pipeline', SALES_PIPELINE_ROLES],
      ['task_assignee', TASK_ASSIGNEE_ROLES],
      ['product_catalog', PRODUCT_CATALOG_ROLES],
      ['project_close', PROJECT_CLOSE_ROLES],
      ['project_field_limited', PROJECT_FIELD_LIMITED_ROLES],
      // The Ad campaign picker on record forms: no constant of its own, the
      // Sales roles read the list.
      ['ad_campaign_read', SALES_PIPELINE_ROLES],
      ['ad_campaign_write', AD_CAMPAIGN_ROLES],
      ['ad_report', AD_CAMPAIGN_ROLES],
    ] as const)('%s', (key, mirror) => {
      expect(sorted(mirror)).toEqual(sorted(rules.roles[key]))
    })

    // The API lets Operation upload attachments too (it works Projects), but
    // the frontend's upload gates (canManageAttachments on the Lead,
    // Prospect, Company and Deal pages) use SALES_PIPELINE_ROLES, and those
    // are pages Operation doesn't use. Not a stale copy: there's no single
    // attachment-roles mirror to compare yet. Left for a decision on whether
    // Operation should upload anywhere in the UI (e.g. Project files).
    it.todo('attachment_upload (API includes Operation; UI gates use SALES_PIPELINE_ROLES)')
  })

  describe('lead scoring', () => {
    const scoring = rules.lead_scoring
    const defaults = scoring.defaults

    it('parts and bands', () => {
      expect(LEAD_SCORE_CATEGORIES).toEqual(scoring.parts)
      expect(LEAD_SCORE_STAGES.map(band => band.key)).toEqual(scoring.bands.stages)
      expect(LEAD_SCORE_GRADES.map(band => band.key)).toEqual(scoring.bands.grades)
    })

    it('default model: weights, full points, recency tiers, decay, band style, thresholds', () => {
      expect(DEFAULT_LEAD_SCORING_MODEL.weights).toEqual(defaults.weights)
      expect(DEFAULT_LEAD_SCORING_MODEL.full_points).toEqual(defaults.full_points)
      expect(DEFAULT_LEAD_SCORING_MODEL.recency_tiers).toEqual(defaults.recency_tiers)
      expect(DEFAULT_LEAD_SCORING_MODEL.decay_percent).toBe(defaults.decay_percent)
      expect(DEFAULT_LEAD_SCORING_MODEL.decay_period_days).toBe(defaults.decay_period_days)
      expect(DEFAULT_LEAD_SCORING_MODEL.band_style).toBe(defaults.band_style)
      expect(DEFAULT_LEAD_SCORING_MODEL.stage_thresholds).toEqual(defaults.stage_thresholds)
      expect(DEFAULT_LEAD_SCORING_MODEL.grade_thresholds).toEqual(defaults.grade_thresholds)
    })

    it('knows the same criterion fields', () => {
      expect(sorted(Object.keys(LEAD_SCORING_FIELDS))).toEqual(sorted(Object.keys(scoring.fields)))
    })

    it.each(Object.entries(scoring.fields))('field %s: categories, match value, threshold, default track', (key, api) => {
      const mirror = LEAD_SCORING_FIELDS[key as keyof typeof LEAD_SCORING_FIELDS]
      expect(mirror).toBeDefined()
      expect(mirror.categories).toEqual(api.categories)
      expect(mirror.match !== 'none').toBe(api.needs_match_value)
      expect(mirror.threshold === 'none' ? '' : mirror.threshold).toBe(api.threshold)
      expect(mirror.minThreshold ?? 0).toBe(api.min_threshold)
      expect(mirror.defaultTrack ?? '').toBe(api.default_track)
    })

    it('knows the same event types, with their track and negative flag', () => {
      expect(sorted(Object.keys(LEAD_EVENT_TYPES))).toEqual(sorted(Object.keys(scoring.event_types)))
      for (const [key, api] of Object.entries(scoring.event_types)) {
        const mirror = LEAD_EVENT_TYPES[key as keyof typeof LEAD_EVENT_TYPES]
        expect(mirror.track, key).toBe(api.track)
        expect(mirror.negative ?? false, key).toBe(api.negative)
      }
    })

    it('tracks', () => {
      // LeadScoreTrack is a type only ('' | 'marketing' | 'sales'); compare
      // against the values the mirrors actually use.
      const used = new Set<string>(['', ...Object.values(LEAD_EVENT_TYPES).map(e => e.track), ...Object.values(LEAD_SCORING_FIELDS).map(f => f.defaultTrack ?? '')])
      expect(sorted([...used])).toEqual(sorted(scoring.tracks))
    })
  })

  describe('lead disqualify reasons', () => {
    it('offers the API\'s reasons, in its order', () => {
      expect([...LEAD_DISQUALIFY_REASONS]).toEqual(rules.lead_disqualify_reasons)
    })

    it('labels every reason in both languages', () => {
      for (const reason of rules.lead_disqualify_reasons) {
        expect(enLeads.disqualify.reasons[reason as LeadDisqualifyReason], reason).toBeTruthy()
        expect(thLeads.disqualify.reasons[reason as LeadDisqualifyReason], reason).toBeTruthy()
      }
    })
  })

  describe('deal outcome factors', () => {
    const outcomes = rules.outcomes

    it('offers the API\'s reasons per result, in its order', () => {
      expect(OUTCOME_REASONS).toEqual(outcomes.reasons)
    })

    it('maps lost reasons onto lost_reason like the API, and asks the same competitor/pricing questions', () => {
      expect(OUTCOME_LOST_REASON_MAP).toEqual(outcomes.lost_reason_map)
      expect([...OUTCOME_COMPETITOR_REASONS]).toEqual(outcomes.competitor_reasons)
      expect(OUTCOME_PRICING_REASONS).toEqual(outcomes.pricing_reasons)
    })

    it('has the API\'s factors, ratings, criteria, note types and limits', () => {
      expect([...OUTCOME_FACTORS]).toEqual(outcomes.factors)
      expect([...OUTCOME_RATINGS]).toEqual(outcomes.ratings)
      expect([...OUTCOME_DECISION_CRITERIA]).toEqual(outcomes.decision_criteria)
      expect([...OUTCOME_NOTE_TYPES]).toEqual(outcomes.note_types)
      expect(OUTCOME_MAX_OTHER_REASONS).toBe(outcomes.max_other_reasons)
      expect(OUTCOME_MAX_TEXT).toBe(outcomes.max_text)
      expect(OUTCOME_MAX_NAME).toBe(outcomes.max_name)
    })

    it('labels every code in both languages', () => {
      for (const locale of [enOutcome, thOutcome]) {
        for (const result of ['won', 'lost', 'qualified'] as const) {
          for (const reason of outcomes.reasons[result]) expect((locale.reasons[result] as Record<string, string>)[reason], `${result}.${reason}`).toBeTruthy()
        }
        for (const factor of outcomes.factors) expect((locale.factors as Record<string, string>)[factor], factor).toBeTruthy()
        for (const rating of outcomes.ratings) expect((locale.ratings as Record<string, string>)[rating], rating).toBeTruthy()
        for (const criterion of outcomes.decision_criteria) expect((locale.criteria as Record<string, string>)[criterion], criterion).toBeTruthy()
        for (const type of outcomes.note_types) expect((locale.noteTypes as Record<string, string>)[type], type).toBeTruthy()
      }
    })
  })

  describe('marketing mode', () => {
    const { marketing } = rules

    it('has the API\'s lists, moves and limits', () => {
      expect(SOCIAL_CHANNELS).toEqual(marketing.channels)
      expect(CONTENT_FORMATS).toEqual(marketing.formats)
      expect(CONTENT_SOURCES).toEqual(marketing.sources)
      expect(CONTENT_STAGES).toEqual(marketing.stages)
      expect(CONTENT_STAGE_MOVES).toEqual(marketing.stage_moves)
      expect(CONTENT_REPEATS).toEqual(marketing.repeats)
      expect(CONTENT_LIMITS).toEqual(marketing.limits)
      expect(TREND_DECISIONS).toEqual(marketing.trend_decisions)
    })

    it('has the API\'s result rules and default settings', () => {
      expect(MARKETING_RESULT_RULES).toEqual(marketing.results)
      expect(DEFAULT_CONTENT_STAGE_DAYS).toEqual(marketing.default_stage_days)
      expect(DEFAULT_CONTENT_CHANNELS).toEqual(marketing.default_channels)
      expect(CONTENT_LINK).toEqual(marketing.links)
    })

    it('has the API\'s roles', () => {
      expect(sorted(MARKETING_ROLES)).toEqual(sorted(rules.roles.marketing))
      expect(sorted(MARKETING_CONTENT_ROLES)).toEqual(sorted(rules.roles.marketing_content))
    })

    it('labels every code in both languages', () => {
      for (const locale of [enMarketing, thMarketing]) {
        const labels = locale as unknown as Record<string, Record<string, string>>
        for (const [group, codes] of [['channels', marketing.channels], ['formats', marketing.formats], ['sources', marketing.sources], ['stages', marketing.stages], ['postStatus', marketing.post_statuses], ['repeats', marketing.repeats]] as const) {
          for (const code of codes) expect(labels[group]![code], `${group}.${code}`).toBeTruthy()
        }
        for (const decision of marketing.trend_decisions) expect((locale.trends.decisions as Record<string, string>)[decision], decision).toBeTruthy()
      }
    })
  })

  describe('brief, estimate, change requests and case studies', () => {
    const { scoping } = rules

    it('has the API\'s lists and limits', () => {
      expect(WORK_TYPES).toEqual(scoping.work_types)
      expect(BRIEF_PLATFORMS).toEqual(scoping.platforms)
      expect(CHANGE_REQUEST_STATUSES).toEqual(scoping.change_request_statuses)
      expect(CHANGE_REQUEST_EDITABLE_STATUSES).toEqual(scoping.change_request_editable_statuses)
      expect(SCOPING_LIMITS).toEqual(scoping.limits)
    })

    it('has a label for every value in both languages', () => {
      for (const locale of [enScoping, thScoping]) {
        expect(Object.keys(locale.workTypes)).toEqual(scoping.work_types)
        expect(Object.keys(locale.platforms)).toEqual(scoping.platforms)
        expect(Object.keys(locale.changeRequests.statuses)).toEqual(scoping.change_request_statuses)
      }
    })
  })
})
