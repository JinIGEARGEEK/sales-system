import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// CRM Settings → weekly Overview Pipeline summary: preview shows the email
// that goes out, and the on/off switch saves without the revenue figures changing.
const SETTINGS = {
  id: 1, quarterly_sales_target: 3000000, annual_revenue_goal: 12000000, lead_scoring_mql_threshold: 50,
  require_signed_contract_before_won: false, weekly_digest_enabled: true, last_weekly_digest_at: null,
  updated_at: new Date().toISOString(), smtp_configured: true,
}

test('weekly summary: preview and switch', async ({ page }) => {
  const patches: Array<Record<string, unknown>> = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, SETTINGS),
    'GET /admin/weekly-digest/preview': route => json(route, {
      subject: 'Weekly pipeline review: 14 Sep - 20 Sep 2026',
      body: 'SUMMARY\n  New Prospects   7 (+4)\n\nNEEDS ATTENTION\n  2 open deals worth ฿1.2M are past their stage\'s stale limit.',
      recipients: ['ceo@example.com', 'manager@example.com'], week_from: '2026-09-14', week_to: '2026-09-20',
      enabled: true, smtp_configured: true, last_sent_at: null,
    }),
    'PATCH /admin/settings': async (route) => {
      patches.push(route.request().postDataJSON())
      await json(route, { ...SETTINGS, weekly_digest_enabled: false })
    },
  })
  await page.goto('/admin/pipeline-config')
  await page.getByRole('tab', { name: /Sales Quota/ }).click()

  const card = page.getByTestId('weekly-digest-card')
  await card.getByTestId('weekly-digest-preview').click()
  const dialog = page.getByRole('dialog', { name: 'Weekly email preview' })
  await expect(dialog).toContainText('Weekly pipeline review: 14 Sep - 20 Sep 2026')
  await expect(dialog).toContainText('ceo@example.com, manager@example.com')
  await expect(dialog.getByTestId('weekly-digest-preview-body')).toContainText('NEEDS ATTENTION')
  await dialog.getByRole('button', { name: 'Close' }).click()

  await card.getByTestId('weekly-digest-enabled').click()
  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toEqual({ quarterly_sales_target: 3000000, annual_revenue_goal: 12000000, weekly_digest_enabled: false })
})

test('weekly summary: a test reaches your bell, and your email when SMTP is set up', async ({ page }) => {
  let testSends = 0
  let smtp = true
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, { ...SETTINGS, smtp_configured: smtp }),
    'POST /admin/weekly-digest/test': async (route) => {
      testSends++
      await json(route, { sent_to: smtp ? 'admin@example.com' : '' })
    },
  })
  await page.goto('/admin/pipeline-config')
  await page.getByRole('tab', { name: /Sales Quota/ }).click()

  const card = page.getByTestId('weekly-digest-card')
  await card.getByTestId('weekly-digest-send-test').click()
  await expect(page.getByText('Test sent to your notifications and admin@example.com').first()).toBeVisible()
  expect(testSends).toBe(1)

  smtp = false
  await page.reload()
  await page.getByRole('tab', { name: /Sales Quota/ }).click()
  await expect(card.getByTestId('weekly-digest-channel')).toHaveText('It arrives in the notification bell.')
  await expect(card.getByTestId('weekly-digest-preview')).toHaveCount(0)
  await card.getByTestId('weekly-digest-send-test').click()
  await expect(page.getByText('Test sent to your notifications', { exact: true }).first()).toBeVisible()
  expect(testSends).toBe(2)
})

// CRM Settings → Quote Document: the Quote PDF letterhead saves through the
// settings PATCH, resending the revenue figures unchanged and the tax ID
// without its dashes.
test('quote document: company details save', async ({ page }) => {
  const patches: Array<Record<string, unknown>> = []
  const profile = {
    company_name: '', company_name_en: '', company_address: '', company_tax_id: '', company_branch_code: '',
    company_phone: '', company_email: '', company_website: '', quote_terms: '',
  }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, { ...SETTINGS, ...profile }),
    'PATCH /admin/settings': async (route) => {
      const body = route.request().postDataJSON()
      patches.push(body)
      await json(route, { ...SETTINGS, ...body })
    },
  })
  await page.goto('/admin/pipeline-config?tab=documents')

  const card = page.getByTestId('company-profile-card')
  await card.getByLabel('Company name (as registered)').fill('บริษัท ตัวอย่าง จำกัด')
  await card.getByLabel('Tax ID').fill('0-1055-55555-55-4')
  await card.getByLabel('Branch code').fill('00000')
  await card.getByLabel('Standard quote terms').fill('ยืนราคา 30 วัน')
  await card.getByRole('button', { name: 'Save' }).click()

  await expect.poll(() => patches.length).toBe(1)
  expect(patches[0]).toEqual({
    quarterly_sales_target: 3000000, annual_revenue_goal: 12000000, ...profile,
    company_name: 'บริษัท ตัวอย่าง จำกัด', company_tax_id: '0105555555554', company_branch_code: '00000', quote_terms: 'ยืนราคา 30 วัน',
  })
  await expect(page.getByText('Company details saved').first()).toBeVisible()
})

// Below lg the sections are the one-row tab strip (lg+ has the sub-nav).
test('tabs that don\'t fit get arrows and the wheel scrolls them', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 800 })
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, SETTINGS),
  })
  await page.goto('/admin/pipeline-config')
  const strip = page.getByTestId('pipeline-config-tabs')
  const lastTab = page.getByRole('tab').last()
  await expect(page.getByTestId('pipeline-config-tabs-scroll-left')).toBeHidden()
  await expect(lastTab).not.toBeInViewport({ ratio: 1 })

  await page.getByTestId('pipeline-config-tabs-scroll-right').click()
  await expect(page.getByTestId('pipeline-config-tabs-scroll-left')).toBeVisible()
  await expect.poll(() => strip.evaluate(el => el.scrollLeft)).toBeGreaterThan(0)

  await strip.hover()
  await page.mouse.wheel(0, 2000)
  await expect(lastTab).toBeInViewport({ ratio: 1 })
  await expect(page.getByTestId('pipeline-config-tabs-scroll-right')).toBeHidden()
})

test('lg+: grouped sub-navigation, ?tab= deep link, and the URL follows the section', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, SETTINGS),
  })
  await page.goto('/admin/pipeline-config?tab=revenue')
  const nav = page.getByTestId('pipeline-config-subnav')
  await expect(nav).toBeVisible()
  await expect(page.getByTestId('pipeline-config-tabs')).toBeHidden()
  await expect(nav).toContainText('Sales pipeline')
  await expect(nav).toContainText('Automation')
  await expect(page.getByRole('tab', { name: /Sales Quota/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('weekly-digest-card')).toBeVisible()

  await page.getByRole('tab', { name: 'Notification Rules' }).click()
  await expect(page).toHaveURL(/\?tab=notifications$/)
  await expect(page.getByTestId('notifications-email-status')).toBeVisible()

  // Arrow keys move along the vertical tablist.
  await page.keyboard.press('ArrowDown')
  await expect(page).toHaveURL(/\?tab=documents$/)
  await expect(page.getByTestId('company-profile-card')).toBeVisible()
})

test('stages reorder by drag and by keyboard, one PATCH per moved row', async ({ page }) => {
  const stage = (id: number, name: string, sortOrder: number, flags: Record<string, boolean> = {}) => ({
    id, name, sort_order: sortOrder, is_active: true, is_won_stage: false, is_lost_stage: false,
    stale_days: null, description: null, default_probability: 50, created_at: null, ...flags,
  })
  let stages = [stage(1, 'Discovery', 1), stage(2, 'Proposal', 2), stage(3, 'Negotiation', 3), stage(4, 'Won', 4, { is_won_stage: true })]
  const patches: Array<{ id: number, body: Record<string, unknown> }> = []
  let failNext = false
  await page.setViewportSize({ width: 1366, height: 900 })
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, SETTINGS),
    'GET /admin/pipeline-stages': route => json(route, stages),
    ...Object.fromEntries([1, 2, 3, 4].map(id => [`PATCH /admin/pipeline-stages/${id}`, async (route: import('@playwright/test').Route) => {
      const body = route.request().postDataJSON()
      if (failNext) {
        failNext = false
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'boom' } }) })
      }
      patches.push({ id, body })
      stages = stages.map(s => (s.id === id ? { ...s, ...body } : s))
      await json(route, stages.find(s => s.id === id))
    }])),
  })
  await page.goto('/admin/pipeline-config')
  const list = page.getByTestId('pipeline-stages-order')
  const names = () => list.getByTestId('stage-order-row').evaluateAll(rows => rows.map(r => r.getAttribute('data-stage-name')))
  await expect.poll(names).toEqual(['Discovery', 'Proposal', 'Negotiation', 'Won'])

  // Drag Negotiation onto Discovery: it goes first, the two it passed shift.
  await list.getByTestId('stage-order-row').nth(2).dragTo(list.getByTestId('stage-order-row').nth(0))
  await expect.poll(() => patches.length).toBe(3)
  expect(patches).toEqual([
    { id: 3, body: { name: 'Negotiation', sort_order: 1, is_won_stage: false, is_lost_stage: false, is_active: true } },
    { id: 1, body: { name: 'Discovery', sort_order: 2, is_won_stage: false, is_lost_stage: false, is_active: true } },
    { id: 2, body: { name: 'Proposal', sort_order: 3, is_won_stage: false, is_lost_stage: false, is_active: true } },
  ])
  await expect(page.getByText('Order saved').first()).toBeVisible()
  await expect.poll(names).toEqual(['Negotiation', 'Discovery', 'Proposal', 'Won'])

  // Keyboard: Alt+Down on Proposal's handle swaps it with Won.
  patches.length = 0
  const handle = list.getByTestId('stage-order-row').nth(2).getByTestId('stage-order-handle')
  await handle.focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(() => patches.map(p => [p.id, p.body.sort_order])).toEqual([[4, 3], [2, 4]])
  await expect.poll(names).toEqual(['Negotiation', 'Discovery', 'Won', 'Proposal'])
  await expect(list.getByTestId('stage-order-row').nth(3).getByTestId('stage-order-handle')).toBeFocused()

  // A failed save puts the order back.
  failNext = true
  await list.getByTestId('stage-order-row').nth(1).getByTestId('stage-order-up').click()
  await expect(page.getByText('boom').first()).toBeVisible()
  await expect.poll(names).toEqual(['Negotiation', 'Discovery', 'Won', 'Proposal'])
})
