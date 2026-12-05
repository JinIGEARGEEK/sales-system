import { describe, it, expect } from 'vitest'
import { previousPeriodRange, periodDelta } from '~/composables/utils/useDashboardDelta'

// The Dashboard's "▲/▼ vs previous period" readouts (pages/index.vue).
describe('previousPeriodRange', () => {
  it('is the equally long window ending the day before', () => {
    expect(previousPeriodRange({ start: '2026-03-01', end: '2026-03-31' })).toEqual({ start: '2026-01-29', end: '2026-02-28' })
    expect(previousPeriodRange({ start: '2026-12-05', end: '2026-12-05' })).toEqual({ start: '2026-12-04', end: '2026-12-04' })
  })

  it('crosses a year boundary and a leap day', () => {
    expect(previousPeriodRange({ start: '2028-01-01', end: '2028-03-31' })).toEqual({ start: '2027-10-02', end: '2027-12-31' })
    expect(previousPeriodRange({ start: '2028-03-01', end: '2028-03-02' })).toEqual({ start: '2028-02-28', end: '2028-02-29' })
  })
})

describe('periodDelta', () => {
  it('gives a rounded percent change for amounts', () => {
    expect(periodDelta(120, 100, 'percent')).toEqual({ direction: 'up', value: 20 })
    expect(periodDelta(50, 200, 'percent')).toEqual({ direction: 'down', value: 75 })
    expect(periodDelta(100, 100, 'percent')).toEqual({ direction: 'flat', value: 0 })
  })

  it('has no percent change from an empty previous period', () => {
    expect(periodDelta(500, 0, 'percent')).toEqual({ direction: 'new', value: 0 })
    expect(periodDelta(0, 0, 'percent')).toBeNull()
  })

  it('gives percentage points for rates', () => {
    expect(periodDelta(34, 30, 'points')).toEqual({ direction: 'up', value: 4 })
    expect(periodDelta(20, 30, 'points')).toEqual({ direction: 'down', value: 10 })
    expect(periodDelta(30, 0, 'points')).toEqual({ direction: 'up', value: 30 })
  })
})
