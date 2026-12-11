// When a Dashboard KPI has nothing to measure yet, and how the annual goal
// is pacing (design-system.md §7, "Dashboard layout"). One rule for every
// tile: a ratio or average with no deals behind it is "Not enough data yet",
// and one measured against a target nobody has set is "No target set"; never
// a misleading 0 days / 0.0x / 0% in red.

export type KpiAvailability = 'ok' | 'noData' | 'noTarget'

export interface ClosedDealCounts {
  won: number
  lost: number
}

// Won/Lost deal counts in the period, from the summary's stage_breakdown
// (its Won/Lost stage rows count deals won/lost in the window, the same
// deals win_rate is computed from). Stage kinds come from the pipeline
// stages' flags (pipelineStagesStore.isWonStage/isLostStage).
export const closedDealCounts = (
  rows: { stage: string, count: number }[],
  isWon: (stage: string) => boolean,
  isLost: (stage: string) => boolean,
): ClosedDealCounts => rows.reduce((acc, row) => ({
  won: acc.won + (isWon(row.stage) ? row.count : 0),
  lost: acc.lost + (isLost(row.stage) ? row.count : 0),
}), { won: 0, lost: 0 })

export interface KpiAvailabilityInput {
  win_rate: number
  won_value: number
  avg_deal_size: number
  avg_sales_cycle_days: number
  quarterly_sales_target: number
  annual_revenue_goal: number
}

export interface DashboardKpiAvailability {
  winRate: KpiAvailability
  avgDealSize: KpiAvailability
  avgSalesCycle: KpiAvailability
  coverage: KpiAvailability
  annualGoal: KpiAvailability
}

// A non-zero figure always counts as data (the stage list may not have
// loaded yet, or a figure may ignore a filter the counts honour, like the
// sales cycle ignoring business unit/channel/tag); a zero one only when
// deals stand behind it.
export const dashboardKpiAvailability = (summary: KpiAvailabilityInput, counts: ClosedDealCounts): DashboardKpiAvailability => {
  const hasWon = counts.won > 0 || summary.won_value > 0
  const hasClosed = hasWon || counts.lost > 0
  return {
    winRate: hasClosed || summary.win_rate > 0 ? 'ok' : 'noData',
    avgDealSize: hasWon || summary.avg_deal_size > 0 ? 'ok' : 'noData',
    // The cycle averages closed (Won or Lost) deals, like the Sales Cycle report.
    avgSalesCycle: hasClosed || summary.avg_sales_cycle_days > 0 ? 'ok' : 'noData',
    coverage: summary.quarterly_sales_target > 0 ? 'ok' : 'noTarget',
    annualGoal: summary.annual_revenue_goal > 0 ? 'ok' : 'noTarget',
  }
}

const dayNumber = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000

// How much of the calendar year (the annual goal's period, Jan 1 to Dec 31)
// has gone by at the end of the viewer's local today: 12 Dec is 346/365.
export const yearElapsedShare = (now: Date = new Date()): number => {
  const start = dayNumber(new Date(now.getFullYear(), 0, 1))
  const daysInYear = dayNumber(new Date(now.getFullYear() + 1, 0, 1)) - start
  return (dayNumber(now) - start + 1) / daysInYear
}

export type GoalPaceStatus = 'ahead' | 'onPace' | 'behind'

export interface GoalPace {
  // Won so far / the goal, and where a straight line to the goal would be
  // by today; whole percents, progress uncapped (can pass 100).
  progressPercent: number
  expectedPercent: number
  status: GoalPaceStatus
}

// Within 5% of the expected amount either way is "on pace".
const PACE_TOLERANCE = 0.05

// null when no goal is set (the tile says "No target set" instead).
export const annualGoalPace = (actual: number, goal: number, now: Date = new Date()): GoalPace | null => {
  if (goal <= 0) return null
  const share = yearElapsedShare(now)
  const expected = goal * share
  const ratio = expected > 0 ? actual / expected : 1
  const status: GoalPaceStatus = ratio >= 1 + PACE_TOLERANCE ? 'ahead' : ratio >= 1 - PACE_TOLERANCE ? 'onPace' : 'behind'
  return {
    progressPercent: Math.round((actual / goal) * 100),
    expectedPercent: Math.round(share * 100),
    status,
  }
}
