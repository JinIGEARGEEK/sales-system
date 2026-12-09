import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Leads list: the Score column uses the Deals board's Lead-card chip: the
// band's temperature icon and name in its colour, the number quieter after it.
const base = { status: 'New', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1, classification: 'none', created_at: new Date().toISOString() }
const LEADS = [
  { ...base, id: 1, name: 'Cold Lead', score: 18, score_band: 'cold' },
  { ...base, id: 2, name: 'Warm Lead', score: 45, score_band: 'warm' },
  { ...base, id: 3, name: 'Hot Lead', score: 88, score_band: 'hot', sales_ready: true },
]

test('the Score column shows the band icon, name and number', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads': route => json(route, LEADS),
  })
  await page.goto('/crm/leads')

  const row = (name: string) => page.locator('tr', { hasText: name }).filter({ visible: true })
  await expect(row('Cold Lead').locator('[title="Lead score 18/100"]')).toHaveText(/Cold\s*18/)
  await expect(row('Warm Lead').locator('[title="Lead score 45/100"]')).toHaveText(/Warm\s*45/)
  await expect(row('Hot Lead').locator('[title="Lead score 88/100"]')).toHaveText(/Hot\s*88 ★/)
  await expect(row('Hot Lead').locator('[title="Lead score 88/100"] .iconify')).toBeVisible()
})
