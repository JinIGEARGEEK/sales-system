import { useI18n } from 'vue-i18n'

// How Marketing mode reads and words its figures. The formulas themselves are
// the API's (internal/marketing); the thresholds here only colour and rank.

export const MARKETING_RESULT_RULES = {
  period_days: 7,
  post_window_days: 30,
  winning_multiple: 2,
  silent_days: 30,
  weekly_post_goal: 2,
  // A post's numbers are asked for from a week after it went out, for two
  // months.
  results_due_days: 7,
  results_due_until_days: 60,
} as const

export const TREND_DECISIONS: TrendDecision[] = ['undecided', 'use', 'skip']

// In full below 10,000, then 186.4K / 1.2M.
export const compactCount = (value: number): string => {
  const units: [number, string][] = [[1_000_000, 'M'], [1_000, 'K']]
  if (Math.abs(value) < 10_000) return Math.round(value).toLocaleString('en-US')
  for (const [size, unit] of units) {
    if (Math.abs(value) >= size) return `${(Math.round((value / size) * 10) / 10).toLocaleString('en-US')}${unit}`
  }
  return String(value)
}

// ── Ads ────────────────────────────────────────────────────────────────

export const AD_ROAS_GOOD = 5.5
export const AD_ROAS_LOW = 3
export const AD_CTR_LOW = 0.8
export const AD_FREQUENCY_HIGH = 2.5

export type AdTone = 'good' | 'bad' | null
export const adRoasTone = (roas: number | null): AdTone => (roas === null ? null : roas >= AD_ROAS_GOOD ? 'good' : roas < AD_ROAS_LOW ? 'bad' : null)
export const adCtrTone = (ctr: number | null): AdTone => (ctr !== null && ctr < AD_CTR_LOW ? 'bad' : null)
export const adFrequencyTone = (frequency: number | null): AdTone => (frequency !== null && frequency >= AD_FREQUENCY_HIGH ? 'bad' : null)

export type AdStepCode = 'fix_low_roas' | 'refresh_creative' | 'fix_opening' | 'scale_winner' | 'add_delivery'
export interface AdStep {
  code: AdStepCode
  row: AdPerformanceRow | null
}
const mostSpend = (rows: AdPerformanceRow[]) => [...rows].sort((a, b) => b.spend - a.spend)[0]

// Up to three things to do about the ads, worked out from the period's
// numbers; each names the running campaign it is about (the one with the most
// money behind it). Ended campaigns can't be changed, so they are left out.
export const adActionPlan = (rows: readonly AdPerformanceRow[], limit = 3): AdStep[] => {
  const running = rows.filter(row => row.status === 'active' && row.spend > 0)
  const steps: AdStep[] = []
  const add = (code: AdStepCode, matches: (row: AdPerformanceRow) => boolean) => {
    const row = mostSpend(running.filter(matches))
    if (row) steps.push({ code, row })
  }
  add('fix_low_roas', row => adRoasTone(row.roas) === 'bad')
  add('scale_winner', row => adRoasTone(row.roas) === 'good')
  add('refresh_creative', row => adFrequencyTone(row.frequency) === 'bad')
  add('fix_opening', row => adCtrTone(row.ctr) === 'bad')
  if (running.length && running.every(row => row.impressions === null)) steps.push({ code: 'add_delivery', row: null })
  return steps.slice(0, limit)
}

// ── Words ──────────────────────────────────────────────────────────────

export const useMarketingLabels = () => {
  const { t, locale } = useI18n()

  const channelLabel = (channel: SocialChannel | '') => (channel ? t(`marketing.channels.${channel}`) : '-')
  const formatLabel = (format: ContentFormat | '') => (format ? t(`marketing.formats.${format}`) : '-')
  const sourceLabel = (source: ContentSource) => t(`marketing.sources.${source}`)
  const stageLabel = (stage: ContentStage) => t(`marketing.stages.${stage}`)
  const channelOptions = computed<Select[]>(() => SOCIAL_CHANNELS.map(value => ({ value, label: channelLabel(value) })))
  const formatOptions = computed<Select[]>(() => CONTENT_FORMATS.map(value => ({ value, label: formatLabel(value) })))
  const sourceOptions = computed<Select[]>(() => CONTENT_SOURCES.map(value => ({ value, label: sourceLabel(value) })))

  const count = (value: number | null | undefined) => (value === null || value === undefined ? '-' : compactCount(value))
  // "4.6x normal" / "49% below normal"; null has no normal to compare with.
  const timesNormalText = (times: number | null) => {
    if (times === null) return t('marketing.normal.none')
    if (times >= 1) return t('marketing.normal.above', { times: (Math.round(times * 10) / 10).toLocaleString('en-US') })
    return t('marketing.normal.below', { percent: Math.round((1 - times) * 100) })
  }

  const dateIn = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale.value === 'th' ? 'th-TH' : 'en-GB', options).format(dateOnlyToLocalNoon(day))
  // "29 Dec" / "29 ธ.ค."
  const shortDay = (day: string) => dateIn(day, { day: 'numeric', month: 'short' })
  // "Tue 29 Dec"
  const weekdayDay = (day: string) => dateIn(day, { weekday: 'short', day: 'numeric', month: 'short' })
  // 2023-01-01 was a Sunday, so weekday 0 = Sunday lands on it.
  const weekdayName = (weekday: number, style: 'short' | 'long' = 'short') => dateIn(`2023-01-0${weekday + 1}`, { weekday: style })
  // "December 2569": the app's Buddhist year, in both languages.
  const monthName = (month: string) => {
    const { buddhistYear } = useFormatter()
    return `${dateIn(`${month}-01`, { month: 'long' })} ${buddhistYear(Number(month.slice(0, 4)))}`
  }
  // A chart's axis label: "Dec"
  const shortMonth = (month: string) => dateIn(`${month}-01`, { month: 'short' })

  return {
    channelLabel, formatLabel, sourceLabel, stageLabel, channelOptions, formatOptions, sourceOptions,
    count, timesNormalText, shortDay, weekdayDay, weekdayName, monthName, shortMonth,
  }
}
