// The Dashboard's "▲/▼ vs previous period" readouts. The previous period is
// the equally long window just before the selected one, by days rather than
// calendar months (1–31 Mar → the 31 days before: 29 Jan–28 Feb in a
// non-leap year), fetched with a second GET /dashboard/summary and the same
// non-date filters. Only period figures get a delta (won value, win rate): open
// pipeline/forecast are a snapshot of today, not of the window.

const DAY_MS = 86_400_000

const toDayNumber = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return Date.UTC(year!, month! - 1, day!) / DAY_MS
}

const fromDayNumber = (dayNumber: number) => new Date(dayNumber * DAY_MS).toISOString().slice(0, 10)

// Inclusive YYYY-MM-DD range → the same-length range ending the day before.
// Pure calendar-day arithmetic in UTC, so no timezone can shift a day.
export const previousPeriodRange = (range: { start: string, end: string }): { start: string, end: string } => {
  const start = toDayNumber(range.start)
  const end = toDayNumber(range.end)
  const length = Math.max(1, end - start + 1)
  return { start: fromDayNumber(start - length), end: fromDayNumber(start - 1) }
}

export type PeriodDelta =
  | { direction: 'up' | 'down' | 'flat', value: number }
  // Something now, nothing before: a percent change has no meaning.
  | { direction: 'new', value: 0 }

// `percent`: relative change of an amount, rounded to a whole percent.
// `points`: difference of two percentages (win rate), in percentage points.
export const periodDelta = (current: number, previous: number, kind: 'percent' | 'points'): PeriodDelta | null => {
  if (kind === 'percent') {
    if (previous === 0) return current === 0 ? null : { direction: 'new', value: 0 }
    const change = Math.round(((current - previous) / Math.abs(previous)) * 100)
    return { direction: change > 0 ? 'up' : change < 0 ? 'down' : 'flat', value: Math.abs(change) }
  }
  const change = Math.round(current - previous)
  return { direction: change > 0 ? 'up' : change < 0 ? 'down' : 'flat', value: Math.abs(change) }
}
