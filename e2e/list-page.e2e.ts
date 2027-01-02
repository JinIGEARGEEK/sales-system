import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// List pages (CrmListPage): a record's name in the table is a real link
// (cmd/ctrl-click opens a new tab), an unowned record says "Unassigned" on
// desktop, a missing company reads "No company" in the table and prints no
// line on a Kanban card, and the Deals list's Select sits in the header.
const LEAD = { id: 41, name: 'Walk-in Lead', status: 'New', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1, classification: 'none', score: 0, created_at: new Date().toISOString() }
const STAGES = ['Discovery', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null, created_at: null,
}))
const DEAL = {
  id: 31, title: 'Renewal Deal', value: 500000, stage: 'Discovery', status: 'open', company_id: 1, contact_id: null,
  assigned_to: null, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 20, lost_reason: null, forecast_category: 'Pipeline', expected_close_date: null, created_at: new Date().toISOString(),
}

const ACME = { id: 1, name: 'Acme Co', tags: [], status: 'active', created_at: new Date().toISOString() }

test('a Lead name is a real link and the row shows no-company and no-owner wording', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, { New: 1 }),
  })
  await page.goto('/crm/leads')

  const link = page.getByTestId('table-cell-link').filter({ hasText: 'Walk-in Lead' })
  await expect(link).toBeVisible()
  await expect(link).toHaveAttribute('href', '/crm/leads/41')
  const row = page.locator('tbody tr').filter({ hasText: 'Walk-in Lead' })
  await expect(row.getByTestId('company-label')).toHaveText('No company')
  await expect(row).toContainText('Unassigned')

  // Cmd/Ctrl-click opens the Lead in a new tab and leaves the list alone.
  // The new tab gets its own quiet API answers (page routes are per tab), so
  // it doesn't sign the shared session out.
  await page.context().route(/\/api\/v1\//, route => json(route, route.request().url().includes('/auth/me') ? ADMIN : []))
  const [newTab] = await Promise.all([
    page.context().waitForEvent('page'),
    link.click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] }),
  ])
  // Waits: the tab can still be at about:blank when it is announced.
  await expect(newTab).toHaveURL(/\/crm\/leads\/41$/)
  await expect(page).toHaveURL(/\/crm\/leads$/)
  await newTab.close()

  // Keyboard: the link takes focus and Enter opens it.
  await link.focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/crm\/leads\/41$/)
})

test.describe('Deals', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /admin/pipeline-stages': route => json(route, STAGES),
      'GET /deals': (route, url) => json(route, !url.searchParams.get('stage') || url.searchParams.get('stage') === 'Discovery' ? [DEAL] : []),
      'GET /leads': route => json(route, [LEAD]),
      'GET /companies': route => json(route, [ACME]),
      'GET /companies/1': route => json(route, ACME),
    })
  })

  test('a Kanban card without a company prints no company line', async ({ page }) => {
    await page.goto('/crm/deals')
    const leadCard = page.getByTestId('pipeline-card-lead-41')
    await expect(leadCard).toBeVisible()
    await expect(leadCard).not.toContainText('No company')
    await expect(leadCard.locator('p', { hasText: /^\s*-\s*$/ })).toHaveCount(0)
    await expect(page.getByTestId('pipeline-card-deal-31')).toContainText('Acme Co')
  })

  test('the list view links the Deal name and puts Select in the header', async ({ page }) => {
    await page.goto('/crm/deals?view=list')
    await expect(page.getByTestId('table-cell-link').filter({ hasText: 'Renewal Deal' })).toHaveAttribute('href', '/crm/deals/31')

    const select = page.getByTestId('header-actions').getByTestId('deals-select-toggle')
    await expect(select).toHaveText('Select')
    await select.click()
    await expect(select).toHaveText('Cancel Selection')
    await expect(page.locator('tbody [role="checkbox"]')).toHaveCount(1)
    await select.click()
    await expect(page.locator('tbody [role="checkbox"]')).toHaveCount(0)
  })
})
