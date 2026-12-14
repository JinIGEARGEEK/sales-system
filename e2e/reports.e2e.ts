import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Reports UX: the hub's attention counts and amounts, the compact filter bar
// (tag dropdown), the context line and the shared empty state.
const TAGS = [
  { id: 1, name: 'Tier 1', category: 'Tier', description: '', status: 'active', created_at: null },
  { id: 2, name: 'Retired', category: 'Tier', description: '', status: 'inactive', created_at: null },
]
const EMPTY_OUTCOMES = {
  won: 0, lost: 0, win_rate: 0, lost_rate: 0, reviewed_won: 0, reviewed_lost: 0, won_value: 0, lost_value: 0,
  avg_value_won: 0, avg_value_lost: 0, won_reasons: [], lost_reasons: [], pricing: { won_due_to_pricing: 0, lost_due_to_pricing: 0 }, factors: [],
}
const OUTCOMES = {
  ...EMPTY_OUTCOMES,
  won: 3, lost: 1, win_rate: 75, lost_rate: 25, reviewed_won: 2, reviewed_lost: 1, won_value: 900000, lost_value: 200000,
  avg_value_won: 300000, avg_value_lost: 200000,
  won_reasons: [{ reason: 'strong_proposal', count: 2, value: 600000 }, { reason: 'unreviewed', count: 1, value: 300000 }],
  lost_reasons: [{ reason: 'competitor_pricing', count: 1, value: 200000 }],
  pricing: { won_due_to_pricing: 0, lost_due_to_pricing: 1 },
  factors: [{ factor: 'pricing', won: { good: 2 }, lost: { poor: 1 } }],
}
const STALLED = [
  { deal_id: 1, deal_title: 'ERP Rollout', company_name: 'Acme Co', stage: 'Proposal', value: 1200000, assigned_to: null, assigned_to_name: '', last_activity_at: null, days_stalled: 30 },
  { deal_id: 2, deal_title: 'Website', company_name: 'Beta Ltd', stage: 'Discovery', value: 200000, assigned_to: null, assigned_to_name: '', last_activity_at: null, days_stalled: 20 },
]

test.describe('Reports', () => {
  let stalledParams: URLSearchParams[]
  let outcomes: typeof OUTCOMES

  test.beforeEach(async ({ page }) => {
    stalledParams = []
    outcomes = EMPTY_OUTCOMES
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /tags': route => json(route, TAGS),
      'GET /reports/stalled-deals': (route, url) => {
        stalledParams.push(url.searchParams)
        return json(route, STALLED)
      },
      'GET /reports/outstanding-balance': route => json(route, [{ deal_id: 1, outstanding_amount: 1400000 }]),
      'GET /reports/outcomes': route => json(route, outcomes),
      'GET /reports/outcome-competitors': route => json(route, [
        { competitor: 'Rival Co', wins: 1, losses: 3, lost_value: 500000, top_loss_reasons: [{ reason: 'competitor_pricing', count: 2 }, { reason: 'slow_response', count: 1 }] },
      ]),
    })
  })

  test('win/loss analysis shows totals, win rate and the recorded reasons', async ({ page }) => {
    outcomes = OUTCOMES
    await page.goto('/crm/reports/win-loss')
    const summary = page.getByTestId('win-loss-summary')
    await expect(summary).toContainText('75%')
    await expect(summary).toContainText('Lost rate 25%')
    await expect(page.getByTestId('win-loss-won-reasons')).toContainText('Strong proposal')
    await expect(page.getByTestId('win-loss-won-reasons')).toContainText('Not reviewed')
    await expect(page.getByTestId('win-loss-lost-reasons')).toContainText('Competitor pricing')
    await expect(page.getByTestId('win-loss-pricing')).toContainText('Lost due to pricing')
    await expect(page.getByTestId('win-loss-factors')).toContainText('Pricing competitiveness')
  })

  test('competitor analysis lists wins, losses and why we lose', async ({ page }) => {
    await page.goto('/crm/reports/competitors')
    const table = page.getByTestId('competitors-table')
    await expect(table).toContainText('Rival Co')
    await expect(table).toContainText('25%')
    await expect(table).toContainText('Competitor pricing (2), Slow response (1)')
  })

  test('the hub shows a solid count with the money at stake, and a quiet zero', async ({ page }) => {
    await page.goto('/crm/reports')
    await expect(page.getByTestId('attention-count-stalledDeals')).toHaveText('2')
    await expect(page.getByTestId('attention-amount-stalledDeals')).toHaveText('฿1.4M in deal value')
    await expect(page.getByTestId('attention-amount-outstandingBalance')).toHaveText('฿1.4M outstanding')
    await expect(page.getByTestId('attention-count-contractsStuck')).toHaveText('0')
    await expect(page.getByTestId('attention-amount-contractsStuck')).toHaveCount(0)
  })

  test('stalled deals: compact bar, tag dropdown of active tags, context line', async ({ page }) => {
    await page.goto('/crm/reports/stalled-deals')
    await expect(page.getByTestId('report-context-line')).toHaveText('All time · 2 deals')
    await expect(page.getByTestId('report-days-filter')).toContainText('Idle at least')

    await page.locator('[role="combobox"][data-cy="report-company-tag"]').click()
    await expect(page.getByRole('option', { name: 'Retired' })).toHaveCount(0)
    await page.getByRole('option', { name: 'Tier 1' }).click()
    await expect(page).toHaveURL(/company_tag=Tier\+1|company_tag=Tier%201/)
    await expect.poll(() => stalledParams.at(-1)?.get('company_tag')).toBe('Tier 1')
  })

  test('win/loss with nothing in range shows the empty state, and Clear filters resets it', async ({ page }) => {
    await page.goto('/crm/reports/win-loss?date_from=2026-10-01&date_to=2026-11-30')
    const empty = page.getByTestId('report-empty')
    await expect(empty.getByTestId('table-empty')).toHaveAttribute('data-empty-variant', 'filtered')
    await expect(page.getByTestId('report-context-range')).toHaveText('1 Oct 2569 - 30 Nov 2569')
    await empty.getByTestId('table-empty-action').click()
    await expect(page).not.toHaveURL(/date_from/)
    await expect(empty.getByTestId('table-empty')).toHaveAttribute('data-empty-variant', 'empty')
  })
})
