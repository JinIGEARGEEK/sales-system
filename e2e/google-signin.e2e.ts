import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi } from './support'

// Sign in with Google: Google's script is replaced by a stand-in whose
// button hands the page a fake ID token, so the flow runs without Google.
const FAKE_GIS = `
window.google = { accounts: { id: {
  initialize (options) { window.__gis = options },
  renderButton (parent, options) {
    parent.innerHTML = ''
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = 'Sign in with Google (' + options.locale + ')'
    button.setAttribute('data-cy', 'fake-google-button')
    // Google's button is options.width wide and 40px tall, like the real one.
    button.style.width = options.width + 'px'
    button.style.height = '40px'
    button.onclick = () => window.__gis.callback({ credential: 'fake-id-token' })
    parent.appendChild(button)
  },
} } }`

async function openLogin (page: Page, handlers: Parameters<typeof mockApi>[1], { gis = true } = {}) {
  await page.context().addCookies([{ name: 'i18n_redirected', value: 'en', url: 'http://localhost' }])
  await page.addInitScript(() => window.localStorage.setItem('lang', 'en'))
  await page.route('https://accounts.google.com/gsi/client', route => gis
    ? route.fulfill({ status: 200, contentType: 'application/javascript', body: FAKE_GIS })
    : route.abort())
  await mockApi(page, handlers)
  await page.goto('/login')
}

const ON = { enabled: true, client_id: 'test-client.apps.googleusercontent.com', hosted_domain: 'igeargeek.com' }

test('signs in with Google and lands on the app', async ({ page }) => {
  const posts: unknown[] = []
  await openLogin(page, {
    'GET /auth/google/config': route => json(route, ON),
    'POST /auth/google': async (route) => {
      posts.push(route.request().postDataJSON())
      await json(route, { access_token: 'google-token', user: ADMIN })
    },
    'GET /auth/me': route => json(route, ADMIN),
  })
  // Our glass face shows the label; Google's (near-invisible) button lies
  // over it, so a click anywhere on the face reaches Google.
  const face = page.getByTestId('google-signin-face')
  await expect(face).toHaveText('Login with Google')
  await expect(page.getByTestId('fake-google-button')).toBeAttached()
  const box = (await face.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2)
  await expect(page).not.toHaveURL(/\/login/)
  expect(posts).toEqual([{ credential: 'fake-id-token' }])
  expect(await page.evaluate(() => localStorage.getItem('access_token'))).toBe('google-token')
  expect(await page.evaluate(() => (window as unknown as { __gis: { client_id: string } }).__gis.client_id)).toBe(ON.client_id)
})

test('a Google account with no CRM user is told to ask an Admin, and stays on the login page', async ({ page }) => {
  await openLogin(page, {
    'GET /auth/google/config': route => json(route, ON),
    'POST /auth/google': route => route.fulfill({
      status: 403, contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'GOOGLE_ACCOUNT_NOT_REGISTERED', message: 'No account uses x@igeargeek.com' } }),
    }),
  })
  await page.getByTestId('fake-google-button').click()
  await expect(page.getByText('This Google account has no CRM account yet. Ask an Admin to add you in Users.', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
  // The password form is still there.
  await expect(page.locator('input[name="email"]')).toBeVisible()
})

test('a wrong Workspace domain names the allowed one', async ({ page }) => {
  await openLogin(page, {
    'GET /auth/google/config': route => json(route, ON),
    'POST /auth/google': route => route.fulfill({
      status: 403, contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'GOOGLE_DOMAIN_NOT_ALLOWED', message: 'nope' } }),
    }),
  })
  await page.getByTestId('fake-google-button').click()
  await expect(page.getByText('Only igeargeek.com Google accounts can sign in', { exact: true })).toBeVisible()
})

test('no Google button when the API has it switched off', async ({ page }) => {
  await openLogin(page, { 'GET /auth/google/config': route => json(route, { enabled: false, client_id: '', hosted_domain: '' }) })
  await expect(page.locator('input[name="email"]')).toBeVisible()
  await expect(page.getByTestId('google-signin')).toHaveCount(0)
})

test('Google\'s script unreachable: says so, password login still offered', async ({ page }) => {
  await openLogin(page, { 'GET /auth/google/config': route => json(route, ON) }, { gis: false })
  await expect(page.getByTestId('google-signin-unavailable')).toBeVisible()
  await expect(page.locator('input[name="email"]')).toBeVisible()
})

test('API unreachable: retries, then offers Retry instead of an empty card', async ({ page }) => {
  let calls = 0
  let up = false
  await openLogin(page, {
    'GET /auth/google/config': (route) => {
      calls++
      return up ? json(route, { ...ON, password_login_enabled: false }) : route.abort('connectionreset')
    },
  })
  await expect(page.getByTestId('sign-in-loading')).toBeVisible()
  // Three attempts (1s and 3s apart), then the message, with no password
  // form guessed and no Google button.
  await expect(page.getByTestId('sign-in-unreachable')).toBeVisible({ timeout: 15_000 })
  expect(calls).toBe(3)
  await expect(page.locator('input[name="email"]')).toHaveCount(0)
  await expect(page.getByTestId('google-signin')).toHaveCount(0)

  up = true
  await page.getByTestId('sign-in-retry').click()
  await expect(page.getByTestId('google-signin-face')).toHaveText('Login with Google')
  await expect(page.getByTestId('fake-google-button')).toBeAttached()
  await expect(page.getByTestId('sign-in-unreachable')).toHaveCount(0)
  await expect(page.locator('input[name="email"]')).toHaveCount(0)
})
