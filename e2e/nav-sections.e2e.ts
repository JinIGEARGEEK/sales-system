import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The sidebar is grouped by stage (2026-12-05): each section a role can see
// opens with its heading, and a role that sees only Tasks in the Sales
// section (Operation) gets no "Sell" heading over it.
const headingsFor = async (page: import('@playwright/test').Page, role: string) => {
  await signIn(page)
  await mockApi(page, { 'GET /auth/me': route => json(route, { ...ADMIN, role }) })
  await page.goto('/')
  const aside = page.locator('aside nav')
  await expect(aside.getByRole('link', { name: 'Guideline' })).toBeVisible()
  return aside.locator('p').allTextContents().then(texts => texts.map(t => t.trim()))
}

test('Admin sees every section heading, in journey order', async ({ page }) => {
  expect(await headingsFor(page, 'Admin')).toEqual(['Find customers', 'Sell', 'Records', 'Deliver', 'Manage'])
})

test('a Sales Rep sees the sales headings but not Manage', async ({ page }) => {
  expect(await headingsFor(page, 'Sales Rep')).toEqual(['Find customers', 'Sell', 'Records', 'Deliver'])
})

test('Operation gets no "Sell" heading over its Tasks', async ({ page }) => {
  expect(await headingsFor(page, 'Operation')).toEqual(['Deliver'])
  await expect(page.locator('aside nav').getByRole('link', { name: 'Tasks' })).toBeVisible()
})
