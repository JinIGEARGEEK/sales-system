import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Leads list: the status pills carry per-status counts
// (GET /leads/status-counts) and a Lead's status changes inline through
// PATCH /leads/:id/status, without opening the Lead.
const LEAD = { id: 41, name: 'Walk-in Lead', status: 'New', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1, classification: 'none', score: 0, created_at: new Date().toISOString() }

test('status pills show counts and a status changes inline', async ({ page }) => {
  let counts: Record<string, number> = { New: 1, Qualified: 2 }
  const statusPatches: unknown[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, counts),
    'PATCH /leads/41/status': async (route) => {
      statusPatches.push(route.request().postDataJSON())
      counts = { Contacted: 1, Qualified: 2 }
      await json(route, { ...LEAD, status: 'Contacted' })
    },
  })
  await page.goto('/crm/leads')

  const pill = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) })
  await expect(pill('All Status')).toContainText('3')
  await expect(pill('New')).toContainText('1')
  await expect(pill('Contacted')).toContainText('0')

  await page.locator('[data-cy="lead-status-select-41"]:visible').click()
  await page.getByRole('option', { name: 'Contacted' }).click()

  await expect.poll(() => statusPatches).toEqual([{ status: 'Contacted' }])
  await expect(page.getByText('Walk-in Lead moved to Contacted', { exact: true })).toBeVisible()
  await expect(pill('Contacted')).toContainText('1')
  await expect(pill('New')).toContainText('0')
})

// The filter bar can be hidden for more table room; the choice is remembered,
// and while hidden the toggle and a line say filters still apply.
test('the filter bar hides and shows, and remembers the choice', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, { New: 1 }),
  })
  await page.goto('/crm/leads?status=New')
  const bar = page.getByTestId('filter-bar')
  const toggle = page.getByTestId('filter-toggle')
  await expect(bar).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')

  await toggle.click()
  await expect(bar).toBeHidden()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('filter-toggle-count')).toHaveText('1')
  await expect(page.getByTestId('filters-hidden-hint')).toContainText('1 filter applied')
  await expect(page.getByText('Walk-in Lead').filter({ visible: true })).toBeVisible()

  await page.reload()
  await expect(page.getByTestId('filter-bar')).toBeHidden()

  await page.getByTestId('filters-hidden-hint').getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByTestId('filters-hidden-hint')).toHaveCount(0)
  await expect(page.getByTestId('filter-toggle-count')).toHaveCount(0)

  await page.getByTestId('filter-toggle').click()
  await expect(page.getByTestId('filter-bar')).toBeVisible()
})
