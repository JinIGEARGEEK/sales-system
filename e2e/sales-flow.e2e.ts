import { expect, test } from '@playwright/test'
import { ADMIN, fillOutcomeReview, json, mockApi, signIn, todayDateOnly } from './support'

// The sales-flow shortcuts: sending a quote does the follow-up work in one
// step, the Deal header calls/emails/messages its contact and offers to log
// it, Won ends in the payment schedule, a loss over budget leaves a reminder,
// a product renews into a ready-made deal, and a new Lead moves on with its
// first call.
const STAGES = ['Lead', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null, created_at: null,
}))
const now = new Date().toISOString()
const DEAL = {
  id: 31, title: 'Warehouse system', value: 100000, stage: 'Qualified', status: 'open', company_id: 1, contact_id: 1,
  assigned_to: 1, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 30, lost_reason: null, forecast_category: 'Pipeline', expected_close_date: null, created_at: now,
}
const COMPANY = { id: 1, name: 'Acme Co', industry: 'Tech', size: '', revenue_size: '', website: '', tags: [], notes: '', status: 'active', created_at: now, updated_at: now }
const CONTACT = { id: 1, name: 'Somchai', company_id: 1, role_title: '', email: 'somchai@example.com', phone: '081-234-5678', line_id: 'somchai.line', tags: [], is_primary: true, status: 'active', created_at: now }
const QUOTE = {
  id: 8, deal_id: 31, number: 'QT-2026-008', items: [{ description: 'System', qty: 1, price: 100000 }], scope_of_work: 'Build it',
  validity_date: null, status: 'draft', reference_number: null, issue_date: now, credit_days: 30, price_type: 'excl_tax',
  vat_enabled: true, wht_enabled: false, wht_rate: 0, discount_total: 0, notes: null, internal_notes: null, created_at: now,
}
const inDays = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

test.describe('Sales flow shortcuts', () => {
  let sent: Array<{ key: string, body: Record<string, unknown> }>
  let deal: typeof DEAL
  let quote: Record<string, unknown>
  const bodyOf = (key: string) => sent.find(s => s.key === key)?.body

  test.beforeEach(async ({ page, context }) => {
    sent = []
    deal = { ...DEAL }
    quote = { ...QUOTE }
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await signIn(page)
    const record = (key: string, answer: (body: Record<string, unknown>) => unknown, status = 200) => ({
      [key]: async (route: Parameters<typeof json>[0]) => {
        const body = route.request().postDataJSON() ?? {}
        sent.push({ key, body })
        await json(route, answer(body), status)
      },
    })
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /users': route => json(route, [ADMIN]),
      'GET /admin/pipeline-stages': route => json(route, STAGES),
      'GET /deals': route => json(route, [deal]),
      'GET /deals/31': route => json(route, deal),
      'GET /companies/1': route => json(route, COMPANY),
      'GET /companies': route => json(route, [COMPANY]),
      'GET /contacts/1': route => json(route, CONTACT),
      'GET /contacts': route => json(route, [CONTACT]),
      'GET /deals/31/quotes': route => json(route, [quote]),
      'GET /quotes/8/export-pdf': route => route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4' }),
      ...record('PUT /quotes/8', body => (quote = { ...quote, ...body })),
      ...record('POST /activities', body => ({ id: 70, created_by: 'Test Admin', created_by_id: 1, created_at: now, ...body }), 201),
      ...record('POST /tasks', body => ({ id: 77, status: 'pending', created_at: now, ...body }), 201),
      ...record('PATCH /deals/31', body => (deal = { ...deal, ...body })),
      ...record('PATCH /deals/31/stage', (body) => {
        deal = { ...deal, stage: body.stage as string, status: body.stage === 'Won' ? 'won' : body.stage === 'Lost' ? 'lost' : 'open' }
        return deal
      }),
      ...record('POST /deals/31/payment-installments/bulk', () => [], 201),
      'GET /companies/1/products': route => json(route, [{
        id: 5, company_id: 1, product_id: 2, status: 'Active', start_date: now, end_date: null, source_deal_id: 31,
        renewal_date: inDays(20), billing_cycle: 'yearly', price: 24000,
        product: { id: 2, name: 'CRM Pro', category: 'Software', description: '', price: 30000, is_active: true },
      }]),
      'GET /products': route => json(route, [{ id: 2, name: 'CRM Pro', category: 'Software', description: '', price: 30000, is_active: true }]),
    })
  })

  test('sends a quote in one step: PDF, message, activity, task and stage', async ({ page }) => {
    await page.goto('/crm/deals/31/quotes')
    await page.getByTestId('quote-send-8').click()
    const dialog = page.getByRole('dialog', { name: 'Send quote QT-2026-008' })
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('textarea[data-cy="send-quote-message"]')).toHaveValue(/Hello Somchai,[\s\S]*QT-2026-008[\s\S]*฿107,000\.00/)

    // "Proposal Sent" is suggested, and needs a close date first.
    await dialog.getByTestId('send-quote-confirm').click()
    await expect(dialog.getByTestId('send-quote-close-date').first()).toBeVisible()
    expect(sent).toHaveLength(0)
    await dialog.locator('[role="combobox"][data-cy="send-quote-stage"]').click()
    await page.getByRole('option', { name: 'Keep in Qualified' }).click()

    const download = page.waitForEvent('download')
    await dialog.getByTestId('send-quote-confirm').click()
    expect((await download).suggestedFilename()).toBe('QT-2026-008.pdf')

    const done = page.getByRole('dialog', { name: 'Quote QT-2026-008 is ready to send' })
    await expect(done.getByTestId('send-quote-done-activity')).toBeVisible()
    await expect(done.getByTestId('send-quote-done-task')).toBeVisible()
    await expect(done.getByTestId('send-quote-copy-state')).toContainText('Message copied')
    await expect(done.getByTestId('send-quote-line')).toHaveAttribute('href', 'https://line.me/ti/p/~somchai.line')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('Hello Somchai,')

    expect(bodyOf('PUT /quotes/8')).toMatchObject({ status: 'sent' })
    expect(String(bodyOf('PUT /quotes/8')?.validity_date)).toContain(inDays(30))
    expect(bodyOf('POST /tasks')).toMatchObject({ related_type: 'deal', related_id: 31, title: 'Follow up on quote QT-2026-008', assigned_to: 1 })
    expect(bodyOf('PATCH /deals/31/stage')).toBeUndefined()

    await done.getByTestId('send-quote-close').click()
    await expect(done).toBeHidden()
    await expect(page.getByTestId('quote-send-8')).toBeHidden()
  })

  test('the Deal header calls the contact and offers to log it as a call', async ({ page }) => {
    await page.goto('/crm/deals/31/quotes')
    const call = page.getByTestId('header-contact-action-phone')
    await expect(call).toHaveAttribute('href', 'tel:0812345678')
    // The link itself would open a phone app.
    await page.evaluate(() => document.addEventListener('click', (e) => {
      if ((e.target as Element).closest('a[href^="tel:"]')) e.preventDefault()
    }, true))
    await call.click()
    await page.getByRole('button', { name: 'Log it' }).click()
    const dialog = page.getByRole('dialog', { name: 'Log Activity' })
    await expect(dialog.locator('[role="combobox"][data-cy="activity-type"]')).toContainText('Call')
  })

  test('Won offers the payment schedule once Create Project is closed', async ({ page }) => {
    quote = { ...quote, status: 'accepted' }
    await page.goto('/crm/deals/31')
    await page.getByTestId('deal-stage-stepper').getByTestId('deal-stage-step-Won').click()
    await fillOutcomeReview(page, page.getByRole('dialog', { name: /Why did we win/ }), { reason: 'Strong proposal' })
    const project = page.getByRole('dialog', { name: 'Create Project from this Deal?' })
    await expect(project).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(project).toBeHidden()

    const schedule = page.getByRole('dialog', { name: 'Generate Payment Schedule' })
    await expect(schedule).toContainText('฿107,000.00')
    await expect(schedule.locator('input[data-cy="payment-schedule-total"]')).toHaveValue(/107,?000/)
    await schedule.getByTestId('payment-schedule-mode').getByText('Split by percentage').click()
    await schedule.getByTestId('payment-schedule-save').click()
    await expect.poll(() => bodyOf('POST /deals/31/payment-installments/bulk')).toBeTruthy()
    const rows = bodyOf('POST /deals/31/payment-installments/bulk')!.installments as { amount: number }[]
    expect(rows.reduce((sum, row) => sum + row.amount, 0)).toBe(107000)
    await expect(schedule).toBeHidden()
  })

  test('a loss over budget leaves a reminder to check back', async ({ page }) => {
    await page.goto('/crm/deals/31')
    await page.getByTestId('deal-stage-stepper').getByTestId('deal-stage-step-Lost').click()
    const dialog = page.getByRole('dialog', { name: /Why did we lose/ })
    await expect(dialog.getByTestId('outcome-check-back')).toBeHidden()
    await fillOutcomeReview(page, dialog, { reason: 'Budget constraints' })
    await expect.poll(() => bodyOf('POST /tasks')).toMatchObject({ related_id: 31, title: 'Check back with Warehouse system', assigned_to: 1 })
    expect(String(bodyOf('POST /tasks')?.due_date) > todayDateOnly()).toBe(true)
  })

  test('a product renews into a ready-made deal', async ({ page }) => {
    await page.goto('/crm/companies/1?tab=products')
    await page.getByTestId('customer-product-renew-5').click()
    await expect(page).toHaveURL(/\/crm\/deals\/create\?company_id=1&renew_product=5/)
    await expect(page.locator('input[name="title"]')).toHaveValue('Renewal: CRM Pro')
    await expect(page.locator('input[name="value"]')).toHaveValue('24,000')
    await expect(page.getByRole('combobox', { name: 'Product' })).toContainText('CRM Pro')
    await expect(page.getByRole('combobox', { name: 'Contact' })).toContainText('Somchai')
  })
})
