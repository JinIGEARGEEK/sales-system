import { describe, it, expect } from 'vitest'
import {
  OUTCOME_REASONS,
  OUTCOME_LOST_REASON_MAP,
  emptyOutcomeReview,
  outcomeReviewPayload,
  outcomeReviewInputOf,
  outcomeOptionalFilled,
  isCompetitorReason,
  lostReasonForOutcome,
  dealOutcomeResult,
  outcomeEntityFor,
} from '~/composables/utils/useOutcomeFactors'
import { LEAD_DISQUALIFY_REASONS } from '~/composables/utils/useLeadDisqualifyReasons'

const filled = (over: Partial<OutcomeReviewInput> = {}): OutcomeReviewInput => ({
  ...emptyOutcomeReview('2026-12-14'),
  primary_reason: 'competitor_pricing',
  summary: '  Picked X, 12% cheaper  ',
  competitor_name: ' X Co ',
  ...over,
})

describe('useOutcomeFactors', () => {
  it('maps results to the record they belong to', () => {
    expect(outcomeEntityFor('won')).toBe('deal')
    expect(outcomeEntityFor('lost')).toBe('deal')
    expect(outcomeEntityFor('qualified')).toBe('lead')
    expect(outcomeEntityFor('disqualified')).toBe('lead')
    expect(dealOutcomeResult('won')).toBe('won')
    expect(dealOutcomeResult('open')).toBeNull()
  })

  it('a disqualify review reuses the Lead disqualify reasons', () => {
    expect(OUTCOME_REASONS.disqualified).toEqual(LEAD_DISQUALIFY_REASONS)
  })

  it('maps every lost reason onto a Deal lost_reason', () => {
    for (const reason of OUTCOME_REASONS.lost) expect(OUTCOME_LOST_REASON_MAP[reason], reason).toBeTruthy()
    expect(lostReasonForOutcome('price_too_high')).toBe('price')
    expect(lostReasonForOutcome('competitor_relationship')).toBe('competitor')
    expect(lostReasonForOutcome('budget_constraints')).toBe('no_budget')
    expect(lostReasonForOutcome('slow_response')).toBe('other')
    expect(lostReasonForOutcome('something_new')).toBe('other')
  })

  it('asks for the competitor only on a loss to one', () => {
    expect(isCompetitorReason('lost', 'competitor_pricing')).toBe(true)
    expect(isCompetitorReason('lost', 'price_too_high')).toBe(false)
    expect(isCompetitorReason('won', 'competitor_pricing')).toBe(false)
  })

  it('trims text and cleans other reasons: no main reason, no unknown code, at most five', () => {
    const payload = outcomeReviewPayload(filled({
      other_reasons: ['competitor_pricing', 'slow_response', 'nope', 'slow_response', 'price_too_high', 'service_scope_gap', 'technical_limitation', 'delivery_timeline', 'budget_constraints'],
      decision_criteria: ['price', 'price', 'bogus'],
      factors: { pricing: 'poor', bogus: 'good' as OutcomeRating },
    }), 'lost')
    expect(payload.summary).toBe('Picked X, 12% cheaper')
    expect(payload.competitor_name).toBe('X Co')
    expect(payload.other_reasons).toEqual(['slow_response', 'price_too_high', 'service_scope_gap', 'technical_limitation', 'delivery_timeline'])
    expect(payload.decision_criteria).toEqual(['price'])
    expect(payload.factors).toEqual({ pricing: 'poor' })
  })

  it('empties the deal-only sections on a lead review', () => {
    const payload = outcomeReviewPayload(filled({
      primary_reason: 'no_budget',
      factors: { pricing: 'good' },
      competitor_selected: true,
      competitor_advantage: 'Cheaper',
    }), 'disqualified')
    expect(payload.factors).toEqual({})
    expect(payload.competitor_name).toBe('')
    expect(payload.competitor_selected).toBeNull()
    expect(payload.competitor_advantage).toBe('')
  })

  it('works out whether the customer chose the competitor', () => {
    const lostToThem = outcomeReviewPayload(filled({ primary_reason: 'competitor_relationship', competitor_name: 'X Co', competitor_selected: null }), 'lost')
    expect(lostToThem.competitor_selected).toBe(true)
    const won = outcomeReviewPayload(filled({ primary_reason: 'strong_proposal', competitor_name: 'X Co', competitor_selected: true }), 'won')
    expect(won.competitor_selected).toBe(false)
    const wonAlone = outcomeReviewPayload(filled({ primary_reason: 'strong_proposal', competitor_name: '', competitor_selected: null }), 'won')
    expect(wonAlone.competitor_selected).toBeNull()
    const lostOnPrice = outcomeReviewPayload(filled({ primary_reason: 'price_too_high', competitor_name: 'X Co', competitor_selected: false }), 'lost')
    expect(lostOnPrice.competitor_selected).toBe(false)
  })

  it('orders the optional sections by what matters for the result', () => {
    expect(OUTCOME_DETAIL_SECTIONS.lost[0]).toBe('competitor')
    expect(OUTCOME_DETAIL_SECTIONS.won[0]).toBe('lessons')
    expect(OUTCOME_DETAIL_SECTIONS.qualified).not.toContain('factors')
    expect(OUTCOME_DETAIL_SECTIONS.disqualified).not.toContain('competitor')
  })

  it('round-trips a saved review into its edit form', () => {
    const review: OutcomeReview = {
      ...filled({ other_reasons: ['slow_response'], factors: { pricing: 'poor' } }),
      id: 3, entity_type: 'deal', entity_id: 42, result: 'lost', deal_value: 1000,
      decision_date: '2026-12-10T00:00:00Z', reviewed_by: 7, updated_by: 7,
      created_at: '2026-12-10T03:00:00Z', updated_at: '2026-12-10T03:00:00Z',
    }
    const form = outcomeReviewInputOf(review)
    expect(form.decision_date).toBe('2026-12-10')
    expect(form.other_reasons).toEqual(['slow_response'])
    expect(form.other_reasons).not.toBe(review.other_reasons)
    expect(outcomeOptionalFilled(form)).toBe(3) // other reasons, factors, competitor name
  })
})
