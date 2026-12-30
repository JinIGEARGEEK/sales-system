import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import type { ApiHandler } from './support'

// Marketing mode (2026-12-30): the Sales | Marketing switch swaps the menu,
// a card's one button takes its next step, and Operation can only hand in the
// file of a card assigned to it.
const SETTINGS = {
  video_maker_id: null,
  graphics_maker_id: null,
  stage_days: { idea: 2, script: 2, reel: 3, video: 5, carousel: 2, photo: 1, ready: 1 },
  channels: [{ channel: 'instagram', enabled: true, days_ahead: 1, time: '07:30' }],
}
const CARD = {
  id: 5, title: 'Three mistakes on a quote', format: 'reel', source: 'manual', stage: 'idea', idea_status: 'new', hot_reason: '', note: '',
  hook_options: [], selected_hook: 0, script: '', file_url: '', file_public: false, length: '', captions: {}, due_date: null,
  stage_entered_at: '2026-12-01T03:00:00Z', approved_at: null, assignee_ids: [], posts: [], created_by: 1,
  created_at: '2026-12-01T03:00:00Z', updated_at: '2026-12-01T03:00:00Z',
}

// The board with one card; answers its PATCH and records the bodies.
const openAs = async (page: Page, role: string, card: Record<string, unknown> = {}, extra: Record<string, ApiHandler> = {}) => {
  const patches: Record<string, unknown>[] = []
  let current: Record<string, unknown> = { ...CARD, ...card }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, { ...ADMIN, role }),
    'GET /marketing/settings': route => json(route, SETTINGS),
    'GET /marketing/contents': route => json(route, [current]),
    'PATCH /marketing/contents/5': async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      patches.push(body)
      current = { ...current, ...body }
      await json(route, current)
    },
    ...extra,
  })
  return patches
}

test('the switch swaps the menu, and Sales is one click back', async ({ page }) => {
  await openAs(page, 'Admin')
  await page.goto('/')
  const nav = page.locator('aside nav')
  await expect(nav.getByRole('link', { name: 'Leads', exact: true })).toBeVisible()

  await page.locator('aside').getByTestId('workspace-marketing').click()
  await expect(page).toHaveURL(/\/marketing$/)
  await expect(nav.getByRole('link', { name: 'Content board' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Leads', exact: true })).toHaveCount(0)

  await page.locator('aside').getByTestId('workspace-sales').click()
  await expect(nav.getByRole('link', { name: 'Leads', exact: true })).toBeVisible()
})

test('Ad campaigns is only in the Marketing menu, and opening it switches there', async ({ page }) => {
  await openAs(page, 'Admin')
  await page.goto('/')
  const nav = page.locator('aside nav')
  await expect(nav.getByRole('link', { name: 'Leads', exact: true })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Ad campaigns' })).toHaveCount(0)

  await page.goto('/crm/ad-campaigns')
  await expect(nav.getByRole('link', { name: 'Ad campaigns' })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Content board' })).toBeVisible()
})

test('approving an idea starts its script and moves the card', async ({ page }) => {
  const patches = await openAs(page, 'Marketing')
  await page.goto('/marketing/content')
  await expect(page.getByTestId('content-lane-idea').getByTestId('content-card-5')).toBeVisible()

  await page.getByTestId('content-next-5').click()
  await expect(page.getByTestId('content-lane-script').getByTestId('content-card-5')).toBeVisible()
  await expect(page.getByText('Idea approved, script template added', { exact: true })).toBeVisible()
  expect(patches).toHaveLength(1)
  expect(patches[0]).toMatchObject({ stage: 'script', hook_options: ['Three mistakes on a quote'], selected_hook: 0 })
  expect(patches[0]!.script).toContain('Three mistakes on a quote')
})

test('Operation hands in a file only with a link anyone can open', async ({ page }) => {
  const patches = await openAs(page, 'Operation', { stage: 'production', script: 'Ready', assignee_ids: [ADMIN.id] })
  await page.goto('/marketing/content')
  await page.getByTestId('content-next-5').click()

  const dialog = page.getByRole('dialog')
  await dialog.getByPlaceholder('https://drive.google.com/...').fill('https://drive.google.com/file/d/1')
  await dialog.getByTestId('content-card-next').click()
  await expect(dialog.getByTestId('content-file-public-error')).toBeVisible()
  expect(patches).toEqual([])

  await dialog.getByRole('checkbox').click()
  await dialog.getByTestId('content-card-next').click()
  await expect(page.getByTestId('content-lane-ready').getByTestId('content-card-5')).toBeVisible()
  expect(patches).toEqual([{ file_url: 'https://drive.google.com/file/d/1', file_public: true, stage: 'ready' }])
})

test('a Sales Rep has no switch', async ({ page }) => {
  await openAs(page, 'Sales Rep')
  await page.goto('/')
  await expect(page.locator('aside nav').getByRole('link', { name: 'Leads', exact: true })).toBeVisible()
  await expect(page.getByTestId('workspace-switch')).toHaveCount(0)
})

const TASK = {
  id: 9, title: 'Call the print shop', description: '', due_date: '2026-01-05T03:00:00Z', status: 'pending', priority: 'medium',
  related_type: 'company', related_id: 3, assigned_to: ADMIN.id, created_by: ADMIN.id, created_at: '2026-01-01T03:00:00Z', updated_at: '2026-01-01T03:00:00Z',
}
const OVERVIEW: Record<string, ApiHandler> = {
  'GET /dashboard/prospect-summary': route => json(route, { total_prospects: 12, open_prospects: 9, converted_count: 3, conversion_rate: 25, status_breakdown: [], source_breakdown: [] }),
  'GET /tasks': (route, url) => json(route, url.searchParams.has('due_before') && !url.searchParams.has('due_from') ? [TASK] : []),
}

test('Marketing starts on its overview, with its own tasks and Potential Customers', async ({ page }) => {
  await openAs(page, 'Marketing', {}, OVERVIEW)
  await page.goto('/')
  await expect(page).toHaveURL(/\/marketing$/)
  await expect(page.getByTestId('dashboard-my-day')).toContainText('Call the print shop')
  await expect(page.getByTestId('dashboard-prospects')).toContainText('25.0%')

  // Going to Sales works, and a refresh there stays there.
  await page.locator('aside').getByTestId('workspace-sales').click()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Dashboard' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Sales Pipeline Dashboard' })).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
})

for (const [role, start] of [['Marketing', /\/marketing$/], ['Admin', /:\d+\/$/]] as const) {
  test(`signing in as ${role} opens that role's start page`, async ({ page }) => {
    const user = { ...ADMIN, role }
    await page.context().addCookies([{ name: 'i18n_redirected', value: 'en', url: 'http://localhost' }])
    // Last used in Sales: signing in still starts Marketing on its overview.
    await page.addInitScript(() => { window.localStorage.setItem('lang', 'en'); window.localStorage.setItem('workspace-mode', 'sales') })
    await mockApi(page, {
      'GET /auth/google/config': route => json(route, { enabled: false, client_id: '', hosted_domain: '', password_login_enabled: true }),
      'POST /auth/login': route => json(route, { access_token: 'e2e-token', user }),
      'GET /auth/me': route => json(route, user),
      'GET /marketing/settings': route => json(route, SETTINGS),
    })
    await page.goto('/')
    await page.locator('input[name="email"]').fill('someone@example.com')
    await page.locator('input[name="password"]').fill('whatever-1')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()
    await expect(page).toHaveURL(start)
  })
}
