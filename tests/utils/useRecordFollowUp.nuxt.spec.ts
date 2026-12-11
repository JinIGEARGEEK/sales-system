import { describe, it, expect } from 'vitest'
import { daysFromToday, lastActivityAt, nextOpenTask } from '~/composables/utils/useRecordFollowUp'
import { closeDateRequiredForStage } from '~/composables/utils/useDealCloseDate'
import { emptyAdAttribution, hasAdAttribution } from '~/composables/utils/useAdAttribution'

// Friday 25 Sep 2026, mid-afternoon local time.
const NOW = new Date(2026, 8, 25, 15, 30)

describe('record follow-up helpers', () => {
  it('counts whole local days, whatever the time of day', () => {
    expect(daysFromToday(new Date(2026, 8, 25, 0, 5), NOW)).toBe(0)
    expect(daysFromToday(new Date(2026, 8, 26, 23, 0), NOW)).toBe(1)
    expect(daysFromToday(new Date(2026, 8, 24, 23, 59), NOW)).toBe(-1)
    expect(daysFromToday(new Date(2026, 9, 2), NOW)).toBe(7)
  })

  it('picks the open task due soonest (an overdue one first) as the next step', () => {
    const task = (id: number, status: TaskStatus, due: Date) => ({ id, status, due_date: due })
    const tasks = [
      task(1, 'pending', new Date(2026, 9, 1)),
      task(2, 'done', new Date(2026, 8, 1)),
      task(3, 'pending', new Date(2026, 8, 20)),
      task(4, 'pending', new Date(2026, 8, 20)),
    ]
    expect(nextOpenTask(tasks)?.id).toBe(3)
    expect(nextOpenTask([task(2, 'done', new Date())])).toBeUndefined()
  })

  it('reads the newest activity time, or null with none', () => {
    expect(lastActivityAt([])).toBeNull()
    expect(lastActivityAt([{ created_at: new Date(2026, 8, 1) }, { created_at: new Date(2026, 8, 20) }])).toEqual(new Date(2026, 8, 20))
  })

  it('tells whether a record carries any ad attribution', () => {
    expect(hasAdAttribution(emptyAdAttribution())).toBe(false)
    expect(hasAdAttribution({ ...emptyAdAttribution(), utm_source: '  ' })).toBe(false)
    expect(hasAdAttribution({ ...emptyAdAttribution(), utm_source: 'facebook' })).toBe(true)
    expect(hasAdAttribution({ ...emptyAdAttribution(), ad_campaign_id: 7 })).toBe(true)
  })
})

describe('closeDateRequiredForStage', () => {
  // Out of order and renamed on purpose: the rule follows sort_order and the
  // Won/Lost flags, never a stage name.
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

  it('isn\'t required for the first two open stages', () => {
    expect(closeDateRequiredForStage(STAGES, 'New')).toBe(false)
    expect(closeDateRequiredForStage(STAGES, 'Fit Check')).toBe(false)
  })

  it('is required for every later open stage', () => {
    expect(closeDateRequiredForStage(STAGES, 'Talking')).toBe(true)
    expect(closeDateRequiredForStage(STAGES, 'Proposal')).toBe(true)
  })

  it('isn\'t required for Won, Lost, an inactive or unknown stage', () => {
    expect(closeDateRequiredForStage(STAGES, 'Closed Won')).toBe(false)
    expect(closeDateRequiredForStage(STAGES, 'Closed Lost')).toBe(false)
    expect(closeDateRequiredForStage(STAGES, 'Old step')).toBe(false)
    expect(closeDateRequiredForStage([], 'Talking')).toBe(false)
  })
})
