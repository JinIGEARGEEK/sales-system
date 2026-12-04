import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// A long activity note (a pasted meeting summary) shows its first 4 lines
// with Show more / Show less; a short one shows whole, with no toggle.
const now = new Date().toISOString()
const PROSPECT = {
  id: 8, name: 'Yossapat R.', company_id: null, email: '', phone: '', line_id: null, source: 'Social Media', status: 'Engaging',
  assigned_to: null, business_unit: null, business_unit_item: null, tags: [], notes: '', converted_lead_id: null, created_at: now,
}
const SUMMARY = ['Meeting summary', ...Array.from({ length: 14 }, (_, i) => `Point ${i + 1}: discussed the ordering app and delivery`)].join('\n')
const activity = (id: number, notes: string, minutesAgo: number) => ({
  id, type: 'meeting', subject: '', notes, related_type: 'prospect', related_id: 8, created_by: 'Test Admin',
  created_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(), mentioned_user_ids: null,
})

test('long activity notes fold to 4 lines with Show more', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /prospects/8': route => json(route, PROSPECT),
    'GET /activities': route => json(route, [activity(1, SUMMARY, 1), activity(2, 'Short call note', 5)]),
  })
  await page.goto('/crm/prospects/8')

  const notes = page.getByTestId('activity-note')
  await expect(notes).toHaveCount(2)
  const long = notes.first()
  const lineHeight = await long.evaluate(el => Number.parseFloat(getComputedStyle(el).lineHeight))
  const toggles = page.getByTestId('clamped-text-toggle')
  await expect(toggles).toHaveCount(1)
  await expect(toggles).toHaveText(/Show more/)
  expect((await long.boundingBox())!.height).toBeLessThan(lineHeight * 4.5)

  await toggles.click()
  await expect(toggles).toHaveText(/Show less/)
  await expect(toggles).toHaveAttribute('aria-expanded', 'true')
  expect((await long.boundingBox())!.height).toBeGreaterThan(lineHeight * 14)

  await toggles.click()
  await expect(toggles).toHaveText(/Show more/)
  expect((await long.boundingBox())!.height).toBeLessThan(lineHeight * 4.5)
})
