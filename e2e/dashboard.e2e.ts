import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Dashboard redesign (2026-12-05): attention first, four headline KPIs with
// "vs previous period", one period control, a tag dropdown, scope tags on
// figures that ignore the filters, and one-line empty states.
const SUMMARY = {
  open_pipeline_value: 12_900_000, won_value: 4_320_000, win_rate: 34, open_deals_count: 47,
  deals_count: 63, total_deals_count: 212, forecasted_revenue: 5_120_000,
  forecast_by_category: { commit: 2_100_000, best_case: 1_800_000, pipeline: 1_220_000 },
  avg_deal_size: 275_000, avg_sales_cycle_days: 42, pipeline_coverage_ratio: 1.6,
  quarter_pipeline_value: 9_600_000, overdue_pipeline_value: 1_500_000, overdue_pipeline_count: 6,
  undated_pipeline_value: 0, undated_pipeline_count: 0, quarterly_sales_target: 6_000_000,
  pipeline_coverage: {
    status: 'below', ratio: 1.6, needed: 2.94, win_rate: 34 as number | null,
    quarter_pipeline_value: 9_600_000, quarter_won_value: 0, remaining_target: 6_000_000,
  },
  annual_revenue_goal: 24_000_000, annual_revenue_actual: 17_500_000, annual_revenue_progress_ratio: 0.73,
  annual_revenue_trend: [
    { label: 'Oct', actual: 15_000_000, goal_pace: 20_000_000 },
    { label: 'Nov', actual: 17_500_000, goal_pace: 22_000_000 },
  ],
  revenue_trend: [{ label: 'Oct', value: 1_900_000 }, { label: 'Nov', value: 1_600_000 }],
  forecast_trend: [{ label: 'Dec', value: 1_800_000, overdue: 500_000 }, { label: 'Jan', value: 1_200_000, overdue: 0 }],
  stage_breakdown: [], industry_breakdown: [], team_performance: [], upsell_opportunities: [],
}
// The 30 days before 1–30 Nov: won ฿3.456M (so ▲ 25%), win rate 40% (▼ 6 pts).
const PREVIOUS = { ...SUMMARY, won_value: 3_456_000, win_rate: 40 }
// Nothing won or lost yet, and no goal/target set: every ratio/average says
// so instead of a red 0.
const NO_DATA = {
  ...SUMMARY, won_value: 0, win_rate: 0, avg_deal_size: 0, avg_sales_cycle_days: 0,
  pipeline_coverage_ratio: 0, quarterly_sales_target: 0, annual_revenue_goal: 0,
  pipeline_coverage: { ...SUMMARY.pipeline_coverage, status: 'no_target', ratio: 0, needed: 3, win_rate: null, remaining_target: 0 },
  annual_revenue_actual: 0, annual_revenue_progress_ratio: 0, annual_revenue_trend: [],
}
const TAGS = [
  { id: 1, name: 'Tier 1', category: 'Tier', description: '', status: 'active', created_at: null },
  { id: 2, name: 'Retired', category: 'Tier', description: '', status: 'inactive', created_at: null },
]

test.describe('Dashboard', () => {
  let summaryParams: URLSearchParams[]
  let stalled: unknown[]
  let summary: typeof SUMMARY
  let role: string

  test.beforeEach(async ({ page }) => {
    summaryParams = []
    stalled = []
    summary = SUMMARY
    role = 'Admin'
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, { ...ADMIN, role }),
      'GET /tags': route => json(route, TAGS),
      'GET /dashboard/summary': (route, url) => {
        summaryParams.push(url.searchParams)
        return json(route, url.searchParams.get('date_from') === '2026-10-02' ? PREVIOUS : summary)
      },
      'GET /dashboard/lead-summary': route => json(route, { total_leads: 0, new_leads: 0, qualified_leads: 0, disqualified_leads: 0, status_breakdown: [], source_breakdown: [] }),
      'GET /dashboard/prospect-summary': route => json(route, { total_prospects: 12, open_prospects: 9, converted_count: 3, conversion_rate: 25, status_breakdown: [{ status: 'New', count: 9 }], source_breakdown: [] }),
      'GET /reports/stalled-deals': route => json(route, stalled),
    })
  })

  test('compares the period figures with the previous period', async ({ page }) => {
    await page.goto('/?date_from=2026-11-01&date_to=2026-11-30')
    await expect(page.getByRole('heading', { name: 'Sales Pipeline Dashboard' })).toBeVisible()
    await expect(page.getByTestId('dashboard-kpi-won').getByTestId('dashboard-delta')).toHaveText('▲ 25% vs previous period')
    await expect(page.getByTestId('dashboard-kpis-secondary').getByTestId('dashboard-delta')).toHaveText('▼ 6 pts vs previous period')
    await expect(page.getByTestId('dashboard-kpi-forecast')).toContainText('Commit ฿2.1M · Best case ฿1.8M · Pipeline ฿1.2M')
    expect(summaryParams.some(p => p.get('date_from') === '2026-10-02' && p.get('date_to') === '2026-10-31')).toBe(true)
    // The range box shows the Buddhist-era range, not the raw start date.
    await expect(page.locator('input[aria-label="Date Range"]')).toHaveValue('01/11/2569 - 30/11/2569')
  })

  test('without a date range there is nothing to compare with', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('dashboard-kpi-won')).toContainText('฿4.3M')
    await expect(page.getByTestId('dashboard-delta')).toHaveCount(0)
    expect(summaryParams.every(p => !p.get('date_from'))).toBe(true)
  })

  test('attention: only checks with something in them, else one all-clear line', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('dashboard-attention-clear')).toBeVisible()

    stalled = [{ deal_id: 1, value: 1_200_000 }, { deal_id: 2, value: 200_000 }]
    await page.reload()
    const pill = page.getByTestId('dashboard-attention-stalledDeals')
    await expect(pill).toContainText('2')
    await expect(pill).toContainText('฿1.4M')
    await expect(page.getByTestId('dashboard-attention-contractsStuck')).toHaveCount(0)
  })

  test('one period control: Custom range opens the date picker', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('input[aria-label="Date Range"]')).toHaveCount(0)
    await page.locator('[role="combobox"][data-cy="dashboard-period"]').click()
    await page.getByRole('option', { name: 'Custom range…' }).click()
    await expect(page.locator('input[aria-label="Date Range"]')).toBeVisible()
  })

  test('the tag filter is a dropdown of active tags', async ({ page }) => {
    await page.goto('/')
    await page.locator('[role="combobox"][data-cy="dashboard-tag-filter"]').click()
    await expect(page.getByRole('option', { name: 'Retired' })).toHaveCount(0)
    await page.getByRole('option', { name: 'Tier 1' }).click()
    await expect.poll(() => summaryParams.at(-1)?.get('company_tag')).toBe('Tier 1')
  })

  test('empty sections collapse to one line, and widgets that ignore filters say so', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('dashboard-leads-empty')).toHaveText(/No leads yet/)
    await expect(page.getByTestId('dashboard-alerts-empty')).toBeVisible()
    await expect(page.getByTestId('dashboard-my-day-clear')).toBeVisible()
    await expect(page.getByTestId('dashboard-scope-tag').filter({ hasText: 'Ignores filters' }).first()).toBeVisible()
    await expect(page.getByTestId('dashboard-annual-pace-status')).toHaveText('Behind pace by ฿4.5M')
  })

  test('figures with nothing behind them say so, neutrally', async ({ page }) => {
    summary = NO_DATA
    await page.goto('/')
    for (const id of ['dashboard-kpi-win-rate', 'dashboard-kpi-avg-deal-size', 'dashboard-kpi-sales-cycle']) {
      await expect(page.getByTestId(id)).toContainText('Not enough data yet')
    }
    await expect(page.getByTestId('dashboard-kpi-sales-cycle')).not.toContainText('0 days')
    const coverage = page.getByTestId('dashboard-kpi-coverage')
    await expect(coverage).toContainText('No target set')
    await expect(coverage).not.toContainText('0.0x')
    await expect(coverage).not.toContainText('needs')
    const goal = page.getByTestId('dashboard-kpi-annual-goal')
    await expect(goal).toContainText('No target set')
    // An Admin can go and set it.
    await expect(goal.getByTestId('dashboard-set-target-link')).toHaveAttribute('href', '/admin/pipeline-config?tab=revenue')
  })

  test('coverage is judged by the win rate, and overdue deals sit under Open Deals', async ({ page }) => {
    await page.goto('/')
    const coverage = page.getByTestId('dashboard-kpi-coverage')
    await expect(coverage).toContainText('1.6x')
    await expect(coverage).toContainText('Not enough, needs 2.9x')
    await expect(coverage).not.toContainText('overdue')
    await expect(page.getByTestId('dashboard-kpi-open-deals')).toContainText('฿1.5M overdue (6 deals)')
    // Nothing is filtered, so there is nothing to warn about.
    await expect(coverage.getByTestId('dashboard-scope-tag')).toHaveCount(0)

    summary = { ...SUMMARY, pipeline_coverage: { ...SUMMARY.pipeline_coverage, status: 'on_track', ratio: 3.2 } }
    await page.goto('/?business_unit=Software')
    await expect(coverage).toContainText('On track, needs 2.9x')
    await expect(coverage.getByTestId('dashboard-scope-tag')).toHaveText('Whole company')
    await expect(page.getByTestId('dashboard-kpi-annual-goal').getByTestId('dashboard-scope-tag')).toHaveText('Whole company')

    summary = { ...SUMMARY, pipeline_coverage: { ...SUMMARY.pipeline_coverage, status: 'target_met', ratio: 0, quarter_won_value: 6_500_000, remaining_target: 0 } }
    await page.goto('/')
    await expect(coverage).toContainText('Target met')
    await expect(coverage).toContainText('฿6.5M won this quarter')
  })

  test('a Sales Rep starts on My day and their own numbers', async ({ page }) => {
    const top = async (id: string) => (await page.getByTestId(id).boundingBox())!.y
    await page.goto('/')
    await expect(page.getByTestId('dashboard-my-day')).toBeVisible()
    await expect(page.getByTestId('dashboard-kpis')).toBeVisible()
    expect(await top('dashboard-kpis')).toBeLessThan(await top('dashboard-my-day'))
    expect(summaryParams.every(p => !p.get('assigned_to'))).toBe(true)

    role = 'Sales Rep'
    summaryParams = []
    await page.reload()
    await expect.poll(() => summaryParams.at(-1)?.get('assigned_to')).toBe('1')
    await expect(page.getByTestId('dashboard-my-day')).toHaveCount(1)
    expect(await top('dashboard-my-day')).toBeLessThan(await top('dashboard-kpis'))
    // Named even though no team list has loaded, not a bare id.
    await expect(page.getByTestId('dashboard-kpis')).toBeVisible()
    await expect(page.locator('[role="combobox"][data-cy="dashboard-team-filter"]')).toHaveText('Test Admin')
    // Their own numbers are the starting point, not a filter to clear.
    expect(new URL(page.url()).search).toBe('')
    await expect(page.getByTestId('dashboard-clear-filters')).toHaveCount(0)

    // The whole team is a choice, and stays one after a refresh.
    await page.goto('/?assigned_to=all')
    await expect.poll(() => summaryParams.at(-1)?.get('assigned_to')).toBeNull()
    await page.getByTestId('dashboard-clear-filters').click()
    await expect.poll(() => summaryParams.at(-1)?.get('assigned_to')).toBe('1')
    await expect.poll(() => new URL(page.url()).search).toBe('')
  })

  test('the annual goal shows where the team should be by today', async ({ page }) => {
    await page.goto('/')
    const goal = page.getByTestId('dashboard-kpi-annual-goal')
    // ฿17.5M of ฿24M = 73%; the expected share depends on today's date.
    await expect(goal).toContainText('73%')
    await expect(goal).toContainText(/expected \d+% by today/)
    await expect(goal.getByTestId('dashboard-goal-pace-status')).toHaveText(/^(Ahead of pace|On pace|Behind pace)$/)
    await expect(goal.getByTestId('dashboard-goal-pace-bar')).toHaveAttribute('aria-label', /73% of the goal won, \d+% expected by today/)
  })

  test('is Sales only: Potential Customers are on the Marketing overview, except for a Sales Rep', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('dashboard-leads-empty')).toBeVisible()
    await expect(page.getByRole('main').getByRole('tab', { name: 'Marketing' })).toHaveCount(0)
    await expect(page.getByTestId('dashboard-prospects')).toHaveCount(0)

    role = 'Sales Rep'
    await page.reload()
    await expect(page.getByTestId('dashboard-prospects')).toContainText('25.0%')
  })

  test('fades the edge of the upsell list that has more rows', async ({ page }) => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `Company ${i + 1}`, industry: i % 2 ? 'Retail' : '', last_activity_at: null }))
    summary = { ...SUMMARY, upsell_opportunities: rows as never[] }
    await page.goto('/')

    const list = page.getByTestId('upsell-list')
    await list.scrollIntoViewIfNeeded()
    await expect(list.getByRole('link')).toHaveCount(12)
    await expect(page.getByTestId('upsell-count')).toHaveText('12')
    const mask = () => list.evaluate(el => getComputedStyle(el).maskImage)
    const TOP_FADED = /^linear-gradient\((to bottom, )?rgba\(0, 0, 0, 0\)/
    const BOTTOM_FADED = /rgba\(0, 0, 0, 0\)( 100%)?\)$/

    await expect.poll(mask).toMatch(BOTTOM_FADED)
    expect(await mask()).not.toMatch(TOP_FADED)
    await list.evaluate(el => el.scrollTo(0, 100))
    await expect.poll(mask).toMatch(TOP_FADED)
    await list.evaluate(el => el.scrollTo(0, el.scrollHeight))
    await expect.poll(mask).not.toMatch(BOTTOM_FADED)
  })
})
