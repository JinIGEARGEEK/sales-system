import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// PASSWORD_LOGIN_ENABLED off on the API (production): Google only, so no
// password form, no change-password page and no password fields for Admins.
const FAKE_GIS = `
window.google = { accounts: { id: {
  initialize () {},
  renderButton (parent) { parent.innerHTML = '<button type="button" data-cy="fake-google-button">Sign in with Google</button>' },
} } }`

const GOOGLE_ONLY = { enabled: true, client_id: 'test-client.apps.googleusercontent.com', hosted_domain: 'igeargeek.com', password_login_enabled: false }

async function openLogin (page: Page, handlers: Parameters<typeof mockApi>[1]) {
  await page.context().addCookies([{ name: 'i18n_redirected', value: 'en', url: 'http://localhost' }])
  await page.addInitScript(() => window.localStorage.setItem('lang', 'en'))
  await page.route('https://accounts.google.com/gsi/client', route => route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE_GIS }))
  await mockApi(page, handlers)
  await page.goto('/login')
}

test('login page shows only Google', async ({ page }) => {
  await openLogin(page, { 'GET /auth/google/config': route => json(route, GOOGLE_ONLY) })
  await expect(page.getByTestId('fake-google-button')).toBeVisible()
  await expect(page.getByTestId('password-login')).toHaveCount(0)
  await expect(page.locator('input[name="email"]')).toHaveCount(0)
  await expect(page.getByText('or', { exact: true })).toHaveCount(0)
})

test('a login page from before the switch falls back to Google', async ({ page }) => {
  await openLogin(page, {
    'GET /auth/google/config': route => json(route, { ...GOOGLE_ONLY, password_login_enabled: true }),
    'POST /auth/login': route => route.fulfill({
      status: 403, contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'PASSWORD_LOGIN_DISABLED', message: 'Password sign-in is turned off' } }),
    }),
  })
  await page.locator('input[name="email"]').fill('someone@igeargeek.com')
  await page.locator('input[name="password"]').fill('whatever-1')
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Password sign-in is turned off. Sign in with Google.', { exact: true })).toBeVisible()
  await expect(page.getByTestId('password-login')).toHaveCount(0)
  await expect(page.getByTestId('fake-google-button')).toBeVisible()
})

test('neither sign-in method on: says so instead of an empty card', async ({ page }) => {
  await openLogin(page, { 'GET /auth/google/config': route => json(route, { enabled: false, client_id: '', hosted_domain: '', password_login_enabled: false }) })
  await expect(page.getByTestId('sign-in-unavailable')).toBeVisible()
})

test.describe('signed in', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
    await mockApi(page, {
      'GET /auth/google/config': route => json(route, GOOGLE_ONLY),
      'GET /auth/me': route => json(route, ADMIN),
    })
  })

  test('no change-password button, and its page sends you home', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByLabel('Logout')).toBeVisible()
    await expect(page.getByLabel('Change Password')).toHaveCount(0)

    await page.goto('/account/change-password')
    await expect(page).toHaveURL(/\/$/)
  })

  test('Admins create users without a password', async ({ page }) => {
    await page.goto('/admin/users/create')
    await expect(page.locator('input[name="email"]')).toBeVisible()
    await expect(page.locator('input[name="password"]')).toHaveCount(0)
  })
})
