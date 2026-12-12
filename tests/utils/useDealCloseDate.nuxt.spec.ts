import { describe, it, expect } from 'vitest'
import { closeDateRequiredAt, closeDateRequiredForStage, openStageOrder } from '~/composables/utils/useDealCloseDate'
import { dealFollowUpNeeds } from '~/composables/utils/useDealPipelineInsights'

// One Expected Close Date rule for the Deal forms (closeDateRequiredForStage
// → useDealCloseDateRules) and the Kanban's "Keep this deal moving" prompt
// (dealFollowUpNeeds): required from the third open stage on, never for
// Won/Lost. Stages out of order and renamed on purpose: the rule follows
// sort_order and the Won/Lost flags, never a name.
const stage = (name: string, sort_order: number, flags: Partial<PipelineStage> = {}) => ({
  name, sort_order, is_active: true, is_won_stage: false, is_lost_stage: false, ...flags,
})
const STAGES = [
  stage('Closed Won', 9, { is_won_stage: true }),
  stage('Talking', 3),
  stage('New', 0),
  stage('Fit Check', 1),
  stage('Old step', 2, { is_active: false }),
  stage('Proposal', 4),
  stage('Closed Lost', 10, { is_lost_stage: true }),
]
const ORDER = openStageOrder(STAGES)

describe('useDealCloseDate', () => {
  it('orders the open stages by sort_order, without Won/Lost or inactive ones', () => {
    expect(ORDER).toEqual(['New', 'Fit Check', 'Talking', 'Proposal'])
  })

  it('requires a date from the third open stage on', () => {
    expect(ORDER.map(name => closeDateRequiredAt(ORDER, name))).toEqual([false, false, true, true])
    expect(closeDateRequiredAt(ORDER, 'Closed Won')).toBe(false)
    expect(closeDateRequiredAt(ORDER, 'Closed Lost')).toBe(false)
    expect(closeDateRequiredAt(ORDER, 'Old step')).toBe(false)
  })

  it('gives the Deal form and the Kanban follow-up prompt the same answer for every stage', () => {
    // From the first open stage, with no close date and an open task, so
    // the prompt only asks about the date.
    const deal = { stage: 'New' as DealStage, status: 'open' as const, expected_close_date: null }
    for (const target of ORDER.slice(1)) {
      const needs = dealFollowUpNeeds(deal, target, ORDER, true)
      expect(needs?.closeDateRequired, target).toBe(closeDateRequiredForStage(STAGES, target))
    }
    // Won/Lost targets: no prompt at all, and no form rule either.
    for (const target of ['Closed Won', 'Closed Lost']) {
      expect(dealFollowUpNeeds(deal, target, ORDER, false)).toBeNull()
      expect(closeDateRequiredForStage(STAGES, target)).toBe(false)
    }
  })
})
