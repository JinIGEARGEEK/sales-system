import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// CRM Settings → weekly Overview Pipeline email: preview shows exactly what
// goes out, and the on/off switch saves without the revenue figures changing.
const SETTINGS = {
  id: 1, quarterly_sales_target: 3000000, annual_revenue_goal: 12000000, lead_scoring_mql_threshold: 50,
  require_signed_contract_before_won: false, weekly_digest_enabled: true, last_weekly_digest_at: null,
  updated_at: new Date().toISOString(), smtp_configured: true,
}

test('weekly email: preview and switch', async ({ page }) => {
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

test('weekly email: send a test to yourself, only when SMTP is set up', async ({ page }) => {
  let testSends = 0
  let smtp = true
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/settings': route => json(route, { ...SETTINGS, smtp_configured: smtp }),
    'POST /admin/weekly-digest/test': async (route) => {
      testSends++
      await json(route, { sent_to: 'admin@example.com' })
    },
  })
  await page.goto('/admin/pipeline-config')
  await page.getByRole('tab', { name: /Sales Quota/ }).click()

  const card = page.getByTestId('weekly-digest-card')
  await card.getByTestId('weekly-digest-send-test').click()
  await expect(page.getByText('Test email sent to admin@example.com').first()).toBeVisible()
  expect(testSends).toBe(1)

  smtp = false
  await page.reload()
  await page.getByRole('tab', { name: /Sales Quota/ }).click()
  await expect(card.getByTestId('weekly-digest-send-test')).toBeDisabled()
  await expect(card).toContainText('Email isn\'t configured on the server (SMTP)')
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

test('tabs that don\'t fit get arrows and the wheel scrolls them', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 })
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
