import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Every list page's filter bar can be hidden for more table room
// (CrmFilterToggle + useFilterBarVisibility), remembered per page.
const PAGES = [
  '/crm/deals', '/crm/companies', '/crm/contacts', '/crm/tags', '/crm/tasks', '/crm/activities',
  '/crm/projects', '/crm/ad-campaigns', '/admin/users', '/admin/activity-log', '/admin/trash',
]

for (const path of PAGES) {
  test(`${path}: the filter bar hides, and stays hidden after a reload`, async ({ page }) => {
    await signIn(page)
    await mockApi(page, { 'GET /auth/me': route => json(route, ADMIN) })
    await page.goto(path)
    const bar = page.getByTestId('filter-bar')
    const toggle = page.getByTestId('filter-toggle')
    await expect(bar).toBeVisible()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(toggle).toHaveAttribute('aria-controls', await bar.getAttribute('id') ?? 'missing-id')

    await toggle.click()
    await expect(bar).toBeHidden()
    await page.reload()
    await expect(page.getByTestId('filter-toggle')).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('filter-bar')).toBeHidden()
  })
}

test('the choice is per page', async ({ page }) => {
  await signIn(page)
  await mockApi(page, { 'GET /auth/me': route => json(route, ADMIN) })
  await page.goto('/crm/companies')
  await page.getByTestId('filter-toggle').click()
  await expect(page.getByTestId('filter-bar')).toBeHidden()
  await page.goto('/crm/contacts')
  await expect(page.getByTestId('filter-bar')).toBeVisible()
})
