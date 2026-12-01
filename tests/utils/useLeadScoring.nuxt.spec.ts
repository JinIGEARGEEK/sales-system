import { describe, expect, it } from 'vitest'
import {
  DEFAULT_LEAD_SCORING_MODEL,
  LEAD_SCORING_FIELDS,
  leadDecayFactor,
  leadPartScore,
  leadRecencyScore,
  leadScoreBandFor,
  leadScoreBandRanges,
  leadScoringCategoryOf,
  leadScoringDefaultTrack,
  leadWeightedTotal,
} from '~/composables/utils/useLeadScoring'

// Mirrors sales-system-api's internal/scoring tests — the guide's worked
// example must compute exactly what the API stores.
describe('useLeadScoring', () => {
  it('normalizes a part against its full points, clamped to 0–100', () => {
    expect(leadPartScore(75, 75)).toBe(100)
    expect(leadPartScore(60, 75)).toBe(80)
    expect(leadPartScore(120, 75)).toBe(100)
    expect(leadPartScore(-40, 60)).toBe(0)
    expect(leadPartScore(10, 0)).toBe(0)
  })

  it('weights the parts into the total (the CTO example = 84.75)', () => {
    expect(leadWeightedTotal(DEFAULT_LEAD_SCORING_MODEL.weights, { fit: 80, behavior: 90, intent: 75, recency: 100 })).toBe(84.75)
  })

  it('steps Recency down by tier', () => {
    const tiers = DEFAULT_LEAD_SCORING_MODEL.recency_tiers
    expect([0, 1, 3, 20, 45, 60, 61].map(days => leadRecencyScore(tiers, days))).toEqual([100, 100, 75, 50, 25, 25, 0])
  })

  it('decays by whole periods', () => {
    expect(leadDecayFactor(29, 10, 30)).toBe(1)
    expect(leadDecayFactor(30, 10, 30)).toBeCloseTo(0.9)
    expect(leadDecayFactor(75, 10, 30)).toBeCloseTo(0.81)
    expect(leadDecayFactor(400, 0, 30)).toBe(1)
  })

  it('bands a score by stages or grades', () => {
    const stages = DEFAULT_LEAD_SCORING_MODEL
    expect([0, 29, 30, 50, 70, 84, 85].map(n => leadScoreBandFor(stages, n))).toEqual(['cold', 'cold', 'warm', 'mql', 'sql', 'sql', 'hot'])
    expect(leadScoreBandRanges(stages).map(r => [r.key, r.min, r.max])).toEqual([['cold', 0, 29], ['warm', 30, 49], ['mql', 50, 69], ['sql', 70, 84], ['hot', 85, 100]])
    const grades = { ...stages, band_style: 'grades' as const }
    expect([39, 40, 60, 80].map(n => leadScoreBandFor(grades, n))).toEqual(['d', 'c', 'b', 'a'])
  })

  it('maps fields to parts and default tracks like the API', () => {
    expect(leadScoringCategoryOf({ field: 'decision_maker', category: 'fit' })).toBe('fit')
    expect(leadScoringCategoryOf({ field: 'event', category: 'intent' })).toBe('intent')
    expect(LEAD_SCORING_FIELDS.event.threshold).toBe('occurrences')
    expect(leadScoringDefaultTrack('event', 'demo_request')).toBe('sales')
    expect(leadScoringDefaultTrack('event', 'email_open')).toBe('marketing')
    expect(leadScoringDefaultTrack('decision_maker', '')).toBe('')
  })
})
