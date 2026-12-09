import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The Potential Customers board keeps converted ones in a last, read-only
// "Converted to Lead" lane (2026-12-08): they used to vanish once converted.
const base = { company_id: null, assigned_to: null, source: 'Website', tags: [], email: '', phone: '', created_at: '2026-12-01T00:00:00Z', business_unit_item: null }
const OPEN = { ...base, id: 1, name: 'Open One', status: 'New', position: 1, converted_lead_id: null }
// Converted two days ago (local noon, so the day count is stable).
const convertedAt = new Date()
convertedAt.setDate(convertedAt.getDate() - 2)
convertedAt.setHours(12, 0, 0, 0)
const CONVERTED = { ...base, id: 2, name: 'Converted One', status: 'Converted', position: 1, converted_lead_id: 77, stage_entered_at: convertedAt.toISOString() }

test.beforeEach(async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/prospect-stages': route => json(route, [{ id: 1, name: 'New', sort_order: 1, is_active: true, color: '', description: '' }]),
    'GET /prospects': (route, url) => {
      if (url.searchParams.get('status') === 'Converted') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [CONVERTED], page: 1, per_page: 50, total: 64, total_page: 2 }) })
      }
      return json(route, [OPEN])
    },
    'GET /leads/77': route => json(route, { id: 77, name: 'Converted One', status: 'New', source: 'Website', tags: [], company_id: null, assigned_to: null, created_at: '2026-12-07T03:00:00Z' }),
  })
})

test('converted Potential Customers show in a read-only lane that opens their Lead', async ({ page }) => {
  await page.goto('/crm/prospects')
  const lane = page.getByTestId('pipeline-column-Converted')
  await expect(lane).toContainText('Converted to Lead')
  await expect(lane).toContainText('64') // the server's total, not just the loaded ones
  await expect(lane).toContainText('Latest 1 of 64')
  await expect(lane.getByRole('link', { name: 'View all in the list' })).toHaveAttribute('href', /view=list.*status=Converted|status=Converted.*view=list/)

  const card = lane.getByTestId('pipeline-card-prospect-2')
  await expect(card).toHaveAttribute('draggable', 'false')
  await expect(card).toContainText('Open Lead')
  await expect(card.getByTestId('prospect-card-converted-at')).toHaveText('Converted 2 days ago')
  await expect(page.getByTestId('pipeline-move-prospect-2')).toHaveCount(0)
  await expect(page.getByTestId('pipeline-add-Converted')).toHaveCount(0)

  // An open card can't be moved into Converted (conversion is its own action).
  await page.getByTestId('pipeline-card-prospect-1').hover()
  await page.getByTestId('pipeline-move-prospect-1').click()
  await expect(page.getByRole('menuitem', { name: /Converted/ })).toHaveCount(0)
  await page.keyboard.press('Escape')

  await card.click()
  await expect(page).toHaveURL(/\/crm\/leads\/77$/)
})
