import { describe, it, expect } from 'vitest'
import {
  closeDateCue,
  dealFollowUpNeeds,
  laneValueSummary,
  nextTaskByDeal,
} from '~/composables/utils/useDealPipelineInsights'
import { openStageOrder } from '~/composables/utils/useDealCloseDate'
import { daysFromToday } from '~/composables/utils/useRecordFollowUp'

const NOW = new Date(2026, 11, 12, 9, 0)

const stage = (name: string, sort_order: number, flags: Partial<PipelineStage> = {}) => ({
  name, sort_order, is_active: true, is_won_stage: false, is_lost_stage: false, ...flags,
})

const STAGES = [
  stage('Won', 4, { is_won_stage: true }),
  stage('Discovery', 0),
  stage('Proposal Sent', 2),
  stage('Qualified', 1),
  stage('Lost', 5, { is_lost_stage: true }),
  stage('Negotiation', 3),
  stage('Retired', 6, { is_active: false }),
]
const ORDER = openStageOrder(STAGES)

const task = (id: number, related_id: number, due: Date, extra: Partial<Task> = {}): Task => ({
  id, related_type: 'deal', related_id, title: `Task ${id}`, description: '', due_date: due, status: 'pending',
  priority: 'medium', assigned_to: null, created_at: NOW, ...extra,
})

describe('useDealPipelineInsights', () => {
  it('orders the open stages by sort order, without Won/Lost or inactive ones', () => {
    expect(ORDER).toEqual(['Discovery', 'Qualified', 'Proposal Sent', 'Negotiation'])
  })

  describe('laneValueSummary', () => {
    it('sums value and value x probability, using the stage default when a deal has none', () => {
      const summary = laneValueSummary(
        [
          { value: 1_000_000, probability: 50, stage: 'Qualified' },
          { value: 400_000, probability: null, stage: 'Qualified' },
        ],
        name => (name === 'Qualified' ? 25 : null),
      )
      expect(summary).toEqual({ count: 2, value: 1_400_000, weighted: 600_000 })
    })

    it('counts a deal with no probability and no stage default as 0 weighted', () => {
      expect(laneValueSummary([{ value: 100, probability: null, stage: 'X' as DealStage }])).toEqual({ count: 1, value: 100, weighted: 0 })
    })
  })

  describe('closeDateCue', () => {
    it('flags a missing or past date and counts down to a future one', () => {
      expect(closeDateCue(null, NOW)).toEqual({ tone: 'missing', days: 0 })
      expect(closeDateCue(new Date(2026, 11, 9, 12), NOW)).toEqual({ tone: 'overdue', days: 3 })
      expect(closeDateCue(new Date(2026, 11, 12, 23), NOW)).toEqual({ tone: 'today', days: 0 })
      expect(closeDateCue(new Date(2026, 11, 19, 0), NOW)).toEqual({ tone: 'soon', days: 7 })
      expect(closeDateCue(new Date(2027, 0, 30), NOW)).toEqual({ tone: 'later', days: 49 })
    })

    it('counts calendar days, not 24h blocks', () => {
      expect(daysFromToday(new Date(2026, 11, 13, 1), new Date(2026, 11, 12, 23))).toBe(1)
    })
  })

  describe('dealFollowUpNeeds', () => {
    const open: Pick<Deal, 'stage' | 'status' | 'expected_close_date'> = { stage: 'Discovery' as DealStage, status: 'open', expected_close_date: null }

    it('asks for a close date (required past the first qualifying stage) and a next step', () => {
      expect(dealFollowUpNeeds(open, 'Qualified', ORDER, false)).toEqual({ askCloseDate: true, closeDateRequired: false, askNextStep: true })
      expect(dealFollowUpNeeds(open, 'Proposal Sent', ORDER, false)).toEqual({ askCloseDate: true, closeDateRequired: true, askNextStep: true })
    })

    it('asks only for what is missing, and nothing when nothing is', () => {
      const dated = { ...open, expected_close_date: new Date(2027, 0, 1) }
      expect(dealFollowUpNeeds(dated, 'Negotiation', ORDER, false)).toEqual({ askCloseDate: false, closeDateRequired: false, askNextStep: true })
      expect(dealFollowUpNeeds(open, 'Negotiation', ORDER, true)).toEqual({ askCloseDate: true, closeDateRequired: true, askNextStep: false })
      expect(dealFollowUpNeeds(dated, 'Negotiation', ORDER, true)).toBeNull()
    })

    it('skips Won/Lost targets, backward and same-lane moves, and deals that are not open', () => {
      expect(dealFollowUpNeeds(open, 'Won', ORDER, false)).toBeNull()
      expect(dealFollowUpNeeds(open, 'Lost', ORDER, false)).toBeNull()
      expect(dealFollowUpNeeds({ ...open, stage: 'Negotiation' as DealStage }, 'Qualified', ORDER, false)).toBeNull()
      expect(dealFollowUpNeeds(open, 'Discovery', ORDER, false)).toBeNull()
      expect(dealFollowUpNeeds({ ...open, status: 'won' }, 'Negotiation', ORDER, false)).toBeNull()
    })

    it('treats a deal in a retired stage as moving forward', () => {
      expect(dealFollowUpNeeds({ ...open, stage: 'Retired' as DealStage }, 'Qualified', ORDER, false)).not.toBeNull()
    })
  })

  it('nextTaskByDeal keeps each deal\'s soonest pending task', () => {
    const map = nextTaskByDeal([
      task(1, 10, new Date(2026, 11, 20)),
      task(2, 10, new Date(2026, 11, 14)),
      task(3, 11, new Date(2026, 11, 13), { status: 'done' }),
      task(4, 12, new Date(2026, 11, 13), { related_type: 'company' }),
    ])
    expect([...map.keys()]).toEqual([10])
    expect(map.get(10)?.id).toBe(2)
  })
})
