import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The phone shell (below md): full-screen search behind a topbar icon, the
// bottom bar (role-gated like the sidebar), list headers that keep Add and
// put the rest in a more menu, and compact list rows.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const LEAD = { id: 41, name: 'Walk-in Lead', status: 'New', source: 'Website', company_id: 3, assigned_to: 1, tags: [], position: 1, classification: 'none', score: 0, created_at: new Date().toISOString() }
const COMPANY = { id: 3, name: 'Acme Co', industry: 'Software', status: 'Active', tags: [], created_at: new Date().toISOString() }

const noHorizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

async function openAs (page: Page, path: string, role = 'Admin') {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, { ...ADMIN, role }),
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, { New: 1 }),
    'GET /companies': (route, url) => json(route, url.searchParams.get('search') === 'Acme' || !url.searchParams.get('search') ? [COMPANY] : []),
    'GET /companies/3': route => json(route, COMPANY),
    'GET /team-members': route => json(route, [{ id: 1, first_name: 'Test', last_name: 'Admin', role: 'Admin', is_active: true }]),
  })
  await page.goto(path)
}

test('the search icon opens a full-screen search that finds records and closes', async ({ page }) => {
  await openAs(page, '/')
  // The squeezed desktop input isn't shown on a phone.
  await expect(page.getByRole('textbox', { name: 'Search all records' })).toBeHidden()

  await page.getByTestId('global-search-mobile-trigger').click()
  const overlay = page.getByRole('dialog', { name: 'Search' })
  await expect(overlay).toBeVisible()
  const input = overlay.getByRole('textbox', { name: 'Search all records' })
  await expect(input).toBeFocused()

  await input.fill('Acme')
  const result = overlay.getByRole('link', { name: /^Acme Co/ })
  await expect(result).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(overlay).toBeHidden()

  await page.getByTestId('global-search-mobile-trigger').click()
  await expect(overlay).toBeVisible()
  await page.getByTestId('global-search-overlay-close').click()
  await expect(overlay).toBeHidden()

  await page.getByTestId('global-search-mobile-trigger').click()
  await input.fill('Acme')
  await overlay.getByRole('link', { name: /^Acme Co/ }).click()
  await expect(page).toHaveURL(/\/crm\/companies\/3$/)
  await expect(overlay).toBeHidden()
})

test('the bottom bar reaches the sales screens, Quick Add and the menu', async ({ page }) => {
  await openAs(page, '/')
  const nav = page.getByRole('navigation', { name: 'Main screens' })
  await expect(nav).toBeVisible()
  await expect(nav.getByRole('link')).toHaveText(['Leads', 'Deals', 'Tasks'])

  await nav.getByRole('link', { name: 'Deals' }).click()
  await expect(page).toHaveURL(/\/crm\/deals/)
  await expect(nav.getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page')
  await expect(nav.getByRole('link', { name: 'Leads' })).not.toHaveAttribute('aria-current', 'page')

  await page.getByTestId('bottom-nav-quick-add').click()
  await expect(page.getByRole('menuitem', { name: /Log Activity/ })).toBeVisible()
  await page.getByRole('menuitem', { name: /Add Task/ }).click()
  await expect(page.getByRole('dialog').getByLabel('Relates To')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.getByTestId('bottom-nav-menu').click()
  await expect(page.getByRole('dialog', { name: /Navigation menu/ })).toBeVisible()
})

test('the bottom bar only offers what the role sees in the sidebar', async ({ page }) => {
  await openAs(page, '/', 'Operation')
  const nav = page.getByRole('navigation', { name: 'Main screens' })
  await expect(nav.getByRole('link')).toHaveText(['Tasks'])
  await expect(page.getByTestId('bottom-nav-quick-add')).toHaveCount(0)
  await expect(page.getByTestId('bottom-nav-menu')).toBeVisible()
})

test('a list header keeps Add on screen and moves the rest into the more menu', async ({ page }) => {
  await openAs(page, '/crm/leads')
  const add = page.getByRole('button', { name: 'Add Lead' })
  await expect(add).toBeVisible()
  await expect(add).toBeInViewport({ ratio: 1 })
  // The desktop buttons aren't drawn on a phone.
  await expect(page.getByTestId('filter-toggle')).toBeHidden()

  await page.getByTestId('header-actions-more').click()
  await expect(page.getByRole('menuitem', { name: 'Hide filters' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'How scoring works' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Select' })).toBeVisible()
  await page.getByRole('menuitem', { name: 'Hide filters' }).click()
  await expect(page.getByTestId('filter-bar')).toBeHidden()

  await add.click()
  await expect(page).toHaveURL(/\/crm\/leads\/create$/)
})

test('list rows are compact on a phone and the page never scrolls sideways', async ({ page }) => {
  await openAs(page, '/crm/leads')
  const row = page.getByTestId('table-mobile-row').filter({ hasText: 'Walk-in Lead' })
  await expect(row).toBeVisible()
  await expect(row.getByTestId('table-mobile-title').getByRole('link')).toHaveAttribute('href', '/crm/leads/41')
  await expect(row.getByTestId('table-mobile-subtitle')).toContainText('Acme Co')
  await expect(row.getByTestId('table-mobile-subtitle')).toContainText('Website')
  // Unowned: the owner drops out of the meta line ("Assigned To Unassigned").
  await expect(row.getByTestId('table-mobile-meta')).toContainText('Created')
  await expect(row.getByTestId('table-mobile-meta')).not.toContainText('Assigned To')
  // No "Name"/"Company"/"Source" label per field any more.
  await expect(row).not.toContainText('Company')
  const box = await row.boundingBox()
  expect(box!.height).toBeLessThan(130)
  expect(await noHorizontalOverflow(page)).toBe(true)

  // Tapping the row (not its menu) opens the Lead: the title link covers it.
  const meta = await row.getByTestId('table-mobile-meta').boundingBox()
  await page.mouse.click(meta!.x + meta!.width / 2, meta!.y + meta!.height / 2)
  await expect(page).toHaveURL(/\/crm\/leads\/41$/)
})

test.describe('at 360px', () => {
  test.use({ viewport: { width: 360, height: 780 } })

  test('the topbar and a list header fit without scrolling sideways', async ({ page }) => {
    await openAs(page, '/crm/leads')
    for (const id of ['global-search-mobile-trigger', 'notification-bell', 'role-focus-switcher']) {
      await expect(page.getByTestId(id)).toBeInViewport({ ratio: 1 })
    }
    await expect(page.getByRole('button', { name: 'Use as' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add Lead' })).toBeInViewport({ ratio: 1 })
    await expect(page.getByTestId('table-mobile-row').first()).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBe(true)
  })
})
