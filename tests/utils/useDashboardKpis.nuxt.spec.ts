import { describe, expect, it } from 'vitest'
import {
  annualGoalPace,
  closedDealCounts,
  dashboardKpiAvailability,
  yearElapsedShare,
} from '~/composables/utils/useDashboardKpis'

const isWon = (stage: string) => stage === 'Won'
const isLost = (stage: string) => stage === 'Lost'

const EMPTY = {
  win_rate: 0, won_value: 0, avg_deal_size: 0, avg_sales_cycle_days: 0,
  quarterly_sales_target: 0, annual_revenue_goal: 0,
}

describe('closedDealCounts', () => {
  it('sums the Won and Lost stage rows only', () => {
    const rows = [{ stage: 'Lead', count: 9 }, { stage: 'Won', count: 2 }, { stage: 'Lost', count: 3 }]
    expect(closedDealCounts(rows, isWon, isLost)).toEqual({ won: 2, lost: 3 })
    expect(closedDealCounts([], isWon, isLost)).toEqual({ won: 0, lost: 0 })
  })
})

describe('dashboardKpiAvailability', () => {
  it('says no data / no target when nothing stands behind a zero', () => {
    expect(dashboardKpiAvailability(EMPTY, { won: 0, lost: 0 })).toEqual({
      winRate: 'noData', avgDealSize: 'noData', avgSalesCycle: 'noData', coverage: 'noTarget', annualGoal: 'noTarget',
    })
  })

  it('keeps a real 0% win rate when deals were only lost', () => {
    const result = dashboardKpiAvailability(EMPTY, { won: 0, lost: 4 })
    expect(result.winRate).toBe('ok')
    expect(result.avgSalesCycle).toBe('ok')
    // No won deal: nothing to average a won deal's size over.
    expect(result.avgDealSize).toBe('noData')
  })

  it('trusts any non-zero figure even before the stage list has loaded', () => {
    const result = dashboardKpiAvailability(
      { ...EMPTY, win_rate: 34, avg_deal_size: 275_000, avg_sales_cycle_days: 42, quarterly_sales_target: 6_000_000, annual_revenue_goal: 24_000_000 },
      { won: 0, lost: 0 },
    )
    expect(Object.values(result).every(value => value === 'ok')).toBe(true)
  })
})

describe('yearElapsedShare', () => {
  it('counts the whole of today', () => {
    expect(yearElapsedShare(new Date(2026, 0, 1, 8))).toBeCloseTo(1 / 365)
    expect(yearElapsedShare(new Date(2026, 11, 12, 8))).toBeCloseTo(346 / 365)
    expect(yearElapsedShare(new Date(2026, 11, 31, 23))).toBe(1)
    // Leap year.
    expect(yearElapsedShare(new Date(2028, 11, 31, 12))).toBe(1)
  })
})

describe('annualGoalPace', () => {
  const DEC_12 = new Date(2026, 11, 12, 9)

  it('is null with no goal set', () => {
    expect(annualGoalPace(1_000_000, 0, DEC_12)).toBeNull()
  })

  it('reports progress, where it should be by today, and the pace', () => {
    // The screenshot's case: 4% of the goal by mid-December.
    expect(annualGoalPace(1_200_000, 30_000_000, DEC_12)).toEqual({ progressPercent: 4, expectedPercent: 95, status: 'behind' })
    expect(annualGoalPace(28_500_000, 30_000_000, DEC_12)).toMatchObject({ status: 'onPace' })
    expect(annualGoalPace(30_000_000, 30_000_000, DEC_12)).toMatchObject({ progressPercent: 100, status: 'ahead' })
  })

  it('does not cap progress past the goal', () => {
    expect(annualGoalPace(36_000_000, 30_000_000, DEC_12)?.progressPercent).toBe(120)
  })
})
