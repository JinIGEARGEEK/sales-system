import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ADMIN, json, mockApi } from './support'

// One token is shared by every tab, so only the API refusing it (401) may
// sign the user out; an outage or a closed tab must not.
const LEAD = { id: 41, name: 'Walk-in Lead', status: 'New', tags: [], created_at: new Date().toISOString() }
type Answer = 'ok' | 'offline' | number

async function openLeads (page: Page, user: Record<string, unknown> = ADMIN) {
  const api = { me: 'ok' as Answer }
  await page.context().addCookies([{ name: 'i18n_redirected', value: 'en', url: 'http://localhost' }])
  await mockApi(page, {
    'GET /auth/me': (route) => {
      if (api.me === 'ok') return json(route, user)
      if (api.me === 'offline') return route.abort('internetdisconnected')
      return route.fulfill({ status: api.me, contentType: 'application/json', body: JSON.stringify({ error: { code: 'X', message: 'nope' } }) })
    },
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, { New: 1 }),
  })
  // Not signIn(): its init script would put the token back on every reload.
  await page.goto('/login')
  await page.evaluate(() => {
    localStorage.setItem('access_token', 'e2e-token')
    localStorage.setItem('lang', 'en')
  })
  return api
}

const token = (page: Page) => page.evaluate(() => localStorage.getItem('access_token'))
const leadLink = (page: Page) => page.getByTestId('table-cell-link').filter({ hasText: 'Walk-in Lead' })

for (const failure of [503, 404, 'offline'] as const) {
  test(`a refresh while the API answers ${failure} keeps the session; Try again brings the page back`, async ({ page }) => {
    const api = await openLeads(page)
    await page.goto('/crm/leads?search=walk')
    await expect(leadLink(page)).toBeVisible()

    api.me = failure
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Can\'t reach the server' })).toBeVisible()
    expect(await token(page)).toBe('e2e-token')

    // Still down: the screen stays.
    await page.getByTestId('server-unreachable-retry').click()
    await expect(page.getByTestId('server-unreachable-retry')).toBeEnabled()
    await expect(page.getByTestId('server-unreachable')).toBeVisible()

    api.me = 'ok'
    await page.getByTestId('server-unreachable-retry').click()
    await expect(leadLink(page)).toBeVisible()
    await expect(page).toHaveURL(/\/crm\/leads\?search=walk$/)
  })
}

test('a short outage is retried without showing anything', async ({ page }) => {
  const api = await openLeads(page)
  api.me = 503
  page.on('response', (response) => { if (response.url().includes('/auth/me')) api.me = 'ok' })
  await page.goto('/crm/leads')
  await expect(leadLink(page)).toBeVisible()
  await expect(page.getByTestId('server-unreachable')).toHaveCount(0)
})

test('an expired session still goes to the login page', async ({ page }) => {
  const api = await openLeads(page)
  api.me = 401
  await page.goto('/crm/leads')
  await expect(page).toHaveURL(/\/login/)
  expect(await token(page)).toBeNull()
})

test('a session that expired during the outage goes to login and remembers the page', async ({ page }) => {
  const api = await openLeads(page)
  api.me = 503
  await page.goto('/crm/leads')
  await expect(page.getByTestId('server-unreachable')).toBeVisible()
  api.me = 401
  await page.getByTestId('server-unreachable-retry').click()
  await expect(page).toHaveURL(/\/login\?redirect=\/crm\/leads$/)
  await expect(page.getByTestId('server-unreachable')).toHaveCount(0)
  expect(await token(page)).toBeNull()
})

test('Sign in again leaves the screen for the login page', async ({ page }) => {
  const api = await openLeads(page)
  api.me = 503
  await page.goto('/crm/leads')
  await page.getByTestId('server-unreachable-sign-in').click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByTestId('server-unreachable')).toHaveCount(0)
  expect(await token(page)).toBeNull()
})

test('a forced password change still applies after the server is back', async ({ page }) => {
  const api = await openLeads(page, { ...ADMIN, must_change_password: true })
  api.me = 503
  await page.goto('/crm/leads')
  await expect(page.getByTestId('server-unreachable')).toBeVisible()
  api.me = 'ok'
  await page.getByTestId('server-unreachable-retry').click()
  await expect(page).toHaveURL(/\/change-password$/)
})

test('closing a second tab while it loads leaves the first tab signed in', async ({ page }) => {
  await openLeads(page)
  await page.goto('/crm/leads')
  await expect(leadLink(page)).toBeVisible()

  let asked = () => {}
  const pending = new Promise<void>((resolve) => { asked = resolve })
  // The second tab's /auth/me never gets an answer before it closes.
  await page.context().route(/\/api\/v1\//, route => route.request().url().includes('/auth/me') ? asked() : json(route, []))
  const [tab] = await Promise.all([
    page.context().waitForEvent('page'),
    leadLink(page).click({ modifiers: ['ControlOrMeta'] }),
  ])
  await pending
  await tab.close()

  await leadLink(page).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/crm\/leads\/41$/)
  expect(await token(page)).toBe('e2e-token')
})
