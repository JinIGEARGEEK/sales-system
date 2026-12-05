import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Ad attribution + ad spend (2026-12-05): an ad campaign is added and given
// a month of spend, the Ad performance report shows the numbers and ROAS,
// and a Lead created from an ad sends its attribution.
const CAMPAIGN = {
  id: 7, name: 'Facebook lead ads', platform: 'facebook', utm_campaign: 'dec_leadgen', start_date: null, end_date: null,
  budget: 50000, status: 'active', notes: '', total_spend: 0, created_at: '2026-12-01T00:00:00Z',
}

test('add an ad campaign, then record a month of spend', async ({ page }) => {
  const campaigns: Record<string, unknown>[] = []
  const created: unknown[] = []
  const spendPuts: unknown[] = []
  let current: Record<string, unknown> = { ...CAMPAIGN, spend: [] }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /ad-campaigns': route => json(route, campaigns),
    'POST /ad-campaigns': async (route) => {
      created.push(route.request().postDataJSON())
      campaigns.push(current)
      await json(route, current, 201)
    },
    'GET /ad-campaigns/7': route => json(route, current),
    'PUT /ad-campaigns/7/spend': async (route) => {
      const body = route.request().postDataJSON() as { month: string, amount: number }
      spendPuts.push(body)
      current = { ...current, total_spend: body.amount, spend: [{ id: 1, ad_campaign_id: 7, month: body.month, amount: body.amount }] }
      await json(route, current)
    },
  })
  await page.goto('/crm/ad-campaigns')

  await page.getByTestId('ad-campaigns-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[data-cy="ad-campaign-name"]').fill('Facebook lead ads')
  await dialog.locator('input[data-cy="ad-campaign-utm"]').fill('dec_leadgen')
  await dialog.locator('input[data-cy="ad-campaign-budget"]').fill('50000')
  await dialog.getByTestId('ad-campaign-save').click()

  await expect.poll(() => created).toEqual([{
    name: 'Facebook lead ads', platform: 'facebook', utm_campaign: 'dec_leadgen', start_date: null, end_date: null, budget: 50000, status: 'active', notes: '',
  }])
  await expect(page.getByText('Ad campaign added', { exact: true })).toBeVisible()

  await page.getByRole('row', { name: /Facebook lead ads/ }).getByRole('button', { name: 'Actions' }).click()
  await page.getByRole('menuitem', { name: 'Spend' }).click()
  const spend = page.getByRole('dialog')
  await expect(spend.getByTestId('ad-spend-empty')).toBeVisible()
  await spend.locator('input[data-cy="ad-spend-amount"]').fill('12000')
  await spend.getByTestId('ad-spend-save').click()

  await expect.poll(() => spendPuts.length).toBe(1)
  expect((spendPuts[0] as { amount: number }).amount).toBe(12000)
  expect((spendPuts[0] as { month: string }).month).toMatch(/^\d{4}-\d{2}$/)
  await expect(spend.getByTestId('ad-spend-total')).toHaveText('฿12,000.00')
  await expect(spend.getByTestId('ad-spend-budget-state')).toHaveText('฿38,000.00 left')
})

test('the Ad performance report shows spend, results and ROAS', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /reports/ad-performance': route => json(route, {
      rows: [
        { ad_campaign_id: 7, name: 'Facebook lead ads', platform: 'facebook', status: 'active', spend: 10000, leads: 20, qualified_leads: 8, deals: 4, won_deals: 2, won_value: 32000, cost_per_lead: 500, cost_per_won_deal: 5000, roas: 3.2 },
        { ad_campaign_id: 8, name: 'Search ads', platform: 'google', status: 'ended', spend: 0, leads: 0, qualified_leads: 0, deals: 0, won_deals: 0, won_value: 0, cost_per_lead: null, cost_per_won_deal: null, roas: null },
      ],
      totals: { spend: 10000, leads: 20, qualified_leads: 8, deals: 4, won_deals: 2, won_value: 32000, cost_per_lead: 500, cost_per_won_deal: 5000, roas: 3.2 },
    }),
  })
  await page.goto('/crm/reports/ad-performance')

  await expect(page.getByTestId('ad-performance-total-spend')).toHaveText('฿10,000.00')
  await expect(page.getByTestId('ad-performance-total-roas')).toHaveText('3.2x')
  const table = page.getByTestId('ad-performance-table')
  const fb = table.getByRole('row', { name: /Facebook lead ads/ })
  await expect(fb).toContainText('฿500.00')
  await expect(fb).toContainText('3.2x')
  await expect(table.getByRole('row', { name: /Search ads/ })).toContainText('-')
  await expect(table.getByRole('row', { name: /^Total/ })).toContainText('฿32,000.00')
  await expect(page.getByTestId('report-context-line')).toHaveText('All time · 20 leads')
})

test('a Lead created from an ad sends its attribution and shows the campaign', async ({ page }) => {
  const posted: Record<string, unknown>[] = []
  const lead = { id: 50, name: 'Ad Lead', status: 'New', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1, classification: 'none', score: 0, email: '', phone: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null, created_at: new Date().toISOString() }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /ad-campaigns': route => json(route, [CAMPAIGN]),
    'GET /admin/lead-sources': route => json(route, [{ id: 1, name: 'Website', is_active: true }]),
    'POST /leads': async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      posted.push(body)
      Object.assign(lead, { ad_campaign_id: body.ad_campaign_id, utm_source: body.utm_source, utm_medium: '', utm_campaign: '', utm_content: '', utm_term: '', click_id: '' })
      await json(route, lead, 201)
    },
    'GET /leads/50': route => json(route, lead),
  })
  await page.goto('/crm/leads/create')

  await page.locator('input[name="name"]').fill('Ad Lead')
  await page.getByRole('combobox', { name: 'Source' }).click()
  await page.getByRole('option', { name: 'Website' }).click()
  await page.locator('[role="combobox"][data-cy="ad-attribution-campaign"]').click()
  await page.getByRole('option', { name: 'Facebook lead ads' }).click()
  await page.getByTestId('ad-attribution-toggle').click()
  await page.locator('input[data-cy="ad-attribution-utm_source"]').fill(' facebook ')
  await page.getByTestId('lead-create-submit').click()

  await expect.poll(() => posted.length).toBe(1)
  expect(posted[0]).toMatchObject({
    ad_campaign_id: 7, utm_source: 'facebook', utm_medium: '', utm_campaign: '', utm_content: '', utm_term: '', click_id: '',
  })
  await expect(page).toHaveURL(/\/crm\/leads\/50$/)
  await expect(page.getByTestId('ad-campaign-badge')).toHaveText('Ad: Facebook lead ads')
})
