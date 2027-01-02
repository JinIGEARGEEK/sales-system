import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import type { ApiHandler } from './support'

// The software-project flow: brief on the Lead, estimate to quote, change
// requests on a Won Deal, and case studies.
const now = new Date().toISOString()
const DEAL = {
  id: 31, title: 'Ordering app', value: 300000, stage: 'Negotiation', status: 'open', company_id: 1, contact_id: 1,
  assigned_to: null, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 30, lost_reason: null, forecast_category: 'Pipeline', expected_close_date: null, created_at: now,
}
const LEAD = {
  id: 7, name: 'Somchai', email: 's@example.com', phone: '', company_id: null, source: 'Website', status: 'New', assigned_to: null,
  notes: '', tags: [], created_at: now, updated_at: now, converted_deal_id: null, contact_id: null, sales_ready: false, score: 0,
}
const BRIEF = {
  id: 1, lead_id: 7, deal_id: 31, problem: 'Orders get lost', features: 'Member login\nOrder history', users: '', work_types: ['mobile_app'],
  platforms: ['ios', 'android'], integrations: '', budget: '500k', deadline: null, decision_maker: '', updated_at: now,
}
const ROLES = [
  { id: 1, name: 'Developer', day_rate: 8000, day_cost: 4000, is_active: true },
  { id: 2, name: 'Designer', day_rate: 6000, day_cost: 3000, is_active: true },
]
const QUOTE = {
  id: 50, deal_id: 31, number: 'QT2027010001', items: [], scope_of_work: '', validity_date: null, status: 'draft', issue_date: null, credit_days: 0,
  price_type: 'excl_tax', vat_enabled: false, wht_enabled: false, wht_rate: 0, discount_total: 0, notes: '', internal_notes: '', created_at: now,
}

const open = async (page: Page, path: string, handlers: Record<string, ApiHandler>, user = ADMIN) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, user),
    'GET /deals': route => json(route, [DEAL]),
    'GET /deals/31': route => json(route, DEAL),
    'GET /leads/7': route => json(route, LEAD),
    ...handlers,
  })
  await page.goto(path)
}

test('the brief is filled in on the Lead and sent whole', async ({ page }) => {
  let saved: Record<string, unknown> = {}
  await open(page, '/crm/leads/7?tab=brief', {
    'PUT /leads/7/brief': (route) => {
      saved = route.request().postDataJSON()
      return json(route, { ...BRIEF, ...saved, deal_id: null })
    },
  })
  await page.locator('textarea[data-cy="brief-problem"]').fill('Orders get lost')
  await page.getByTestId('brief-work-types-mobile_app').click()
  await page.getByTestId('brief-platforms-ios').click()
  await expect(page.getByTestId('form-save-bar-dirty')).toBeVisible()

  // Looking at another tab and back keeps what was typed.
  await page.getByRole('tab', { name: 'Activity' }).click()
  await page.getByRole('tab', { name: 'Project brief' }).click()
  await expect(page.locator('textarea[data-cy="brief-problem"]')).toHaveValue('Orders get lost')

  await page.getByTestId('brief-save').click()
  await expect(page.getByText('Project brief saved', { exact: true })).toBeVisible()
  expect(saved).toMatchObject({ problem: 'Orders get lost', work_types: ['mobile_app'], platforms: ['ios'], deadline: null })
  await expect(page.getByTestId('form-save-bar-dirty')).toHaveCount(0)
})

const estimateHandlers = (state: { estimate: Record<string, unknown> | null, quote?: Record<string, unknown> }): Record<string, ApiHandler> => ({
  'GET /deals/31/brief': route => json(route, BRIEF),
  'GET /estimate-roles': route => json(route, ROLES),
  'GET /deals/31/estimate': route => json(route, state.estimate),
  'PUT /deals/31/estimate': (route) => {
    const body = route.request().postDataJSON()
    state.estimate = { id: 1, deal_id: 31, updated_at: now, ...body, rates: ROLES.map(role => ({ role_id: role.id, name: role.name, day_rate: role.day_rate, day_cost: role.day_cost })) }
    return json(route, state.estimate)
  },
  'POST /deals/31/quotes': (route) => {
    state.quote = route.request().postDataJSON()
    return json(route, { ...QUOTE, ...state.quote }, 201)
  },
  'GET /quotes/50': route => json(route, { ...QUOTE, ...state.quote }),
})

test('features become an estimate, and the estimate becomes the quote', async ({ page }) => {
  const state: Parameters<typeof estimateHandlers>[0] = { estimate: null }
  await open(page, '/crm/deals/31/scope', estimateHandlers(state))
  await page.getByTestId('estimate-from-features').click()
  await expect(page.locator('input[data-cy="estimate-module-name-1"]')).toHaveValue('Order history')
  await page.locator('input[data-cy="estimate-days-0-1"]').fill('5')
  await page.locator('input[data-cy="estimate-days-0-2"]').fill('1.5')
  await page.locator('input[data-cy="estimate-days-1-1"]').fill('3')
  await page.locator('input[data-cy="estimate-buffer"]').fill('10')
  await expect(page.getByTestId('estimate-module-price-0')).toHaveText('฿53,900.00')
  await expect(page.getByTestId('estimate-price')).toHaveText('฿80,300.00')
  await expect(page.getByTestId('margin-estimate')).toContainText('฿40,150.00 (50%)')

  await page.getByTestId('estimate-create-quote').click()
  await expect(page).toHaveURL(/\/crm\/quotes\/create\?deal_id=31&from=estimate$/)
  await expect(page.getByTestId('quote-from-estimate')).toContainText('Filled in from the estimate')
  await expect(page.locator('textarea[name="scope_of_work"]')).toHaveValue(/Goal\nOrders get lost[\s\S]*- Member login[\s\S]*iOS, Android/)
  await page.getByTestId('quote-create-submit').click()
  await expect(page).toHaveURL(/\/crm\/quotes\/50/)
  expect(state.estimate).toMatchObject({ buffer_percent: 10, modules: [{ name: 'Member login', efforts: [{ role_id: 1, days: 5 }, { role_id: 2, days: 1.5 }] }, { name: 'Order history' }] })
  expect((state.quote!.items as { description: string, price: number }[]).map(({ description, price }) => [description, price])).toEqual([['Member login', 53900], ['Order history', 26400]])

  // The editor shows a manager the margin as a discount is typed.
  await page.locator('input[name="discount_total"]').fill('50000')
  await expect(page.getByTestId('margin-quote')).toContainText('Below cost')
})

test('a Sales Rep estimates without seeing the margin', async ({ page }) => {
  const estimate = { id: 1, deal_id: 31, updated_at: now, buffer_percent: 0, modules: [{ name: 'Login', notes: '', efforts: [{ role_id: 1, days: 2 }] }], rates: [{ role_id: 1, name: 'Developer', day_rate: 7000, day_cost: null }] }
  await open(page, '/crm/deals/31/scope', {
    ...estimateHandlers({ estimate }),
    'GET /estimate-roles': route => json(route, ROLES.map(role => ({ ...role, day_cost: null }))),
  }, { ...ADMIN, role: 'Sales Rep' })
  // Saved at 7,000 a day; the rate card has since moved to 8,000.
  await expect(page.getByTestId('estimate-price')).toHaveText('฿14,000.00')
  await expect(page.getByTestId('margin-card')).toHaveCount(0)
  await page.getByTestId('estimate-rates-changed').getByRole('button', { name: 'Use the new rates' }).click()
  await expect(page.getByTestId('estimate-price')).toHaveText('฿16,000.00')
})

test('an approved change request joins the schedule and what is owed', async ({ page }) => {
  const change = { id: 9, deal_id: 31, number: 1, title: 'Excel export', description: '', amount: 10000, vat_enabled: true, total_amount: 10700, status: 'draft', approved_by_name: '', approved_on: null, installment_id: null, cancel_reason: '', created_at: now }
  let list: Record<string, unknown>[] = []
  const won = { ...DEAL, status: 'won', stage: 'Won' }
  let approval: Record<string, unknown> = {}
  await open(page, '/crm/deals/31/payments', {
    'GET /deals': route => json(route, [won]),
    'GET /deals/31': route => json(route, won),
    'GET /deals/31/change-requests': route => json(route, list),
    'POST /deals/31/change-requests': (route) => {
      list = [{ ...change, ...route.request().postDataJSON() }]
      return json(route, list[0], 201)
    },
    'POST /change-requests/9/approve': (route) => {
      approval = route.request().postDataJSON()
      list = [{ ...change, status: 'approved', approved_by_name: approval.approved_by_name, approved_on: approval.approved_on, installment_id: 4 }]
      return json(route, list[0])
    },
    'GET /deals/31/payment-installments': route => json(route, list[0]?.status === 'approved'
      ? [{ installment: { id: 4, deal_id: 31, amount: 10700, due_date: now, note: 'CR-1: Excel export' }, covered: 0, status: 'upcoming' }]
      : []),
  })
  await page.getByTestId('change-add').click()
  await page.locator('input[data-cy="change-title"]').fill('Excel export')
  await page.locator('input[data-cy="change-amount"]').fill('10000')
  await expect(page.getByTestId('change-total')).toHaveText('Customer pays ฿10,700.00')
  await page.getByTestId('change-save').click()
  await expect(page.getByTestId('change-status-9')).toHaveText('Draft')
  await expect(page.getByTestId('payments-receivable-source')).toContainText('฿300,000.00')

  await page.getByTestId('change-approve-9').click()
  await page.locator('input[data-cy="approve-name"]').fill('Khun Ploy')
  await page.getByTestId('approve-save').click()
  await expect(page.getByTestId('change-status-9')).toHaveText('Approved')
  await expect(page.getByTestId('payments-receivable-source')).toContainText('฿310,700.00')
  await expect(page.getByTestId('payments-receivable-source')).toContainText('includes ฿10,700.00 of changes')
  await expect(page.getByRole('cell', { name: 'CR-1: Excel export' })).toBeVisible()
  expect(approval).toMatchObject({ approved_by_name: 'Khun Ploy' })
  expect(approval.due_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})

test('a case study is added by Marketing and suggested on the Deal', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const study = { id: 3, title: 'Ordering app for a cafe', client_name: '', industry: 'Retail', work_types: ['mobile_app'], summary: 'iOS and Android', result: 'Orders up 30%', url: 'https://example.com/work', is_active: true }
  let payload: Record<string, unknown> = {}
  await open(page, '/marketing/case-studies', {
    'POST /case-studies': (route) => {
      payload = route.request().postDataJSON()
      return json(route, study, 201)
    },
    'GET /deals/31/case-studies': route => json(route, [{ ...study, matches_industry: true, matched_work_types: ['mobile_app'] }]),
  })
  await expect(page.getByTestId('marketing-section-tabs').getByRole('tab', { name: 'Case studies' })).toHaveAttribute('aria-selected', 'true')
  await page.getByTestId('case-study-add').click()
  await page.locator('input[data-cy="case-study-title"]').fill('Ordering app for a cafe')
  await page.getByTestId('case-study-work-types-mobile_app').click()
  await page.getByTestId('case-study-save').click()
  await expect(page.getByTestId('case-study-3')).toContainText('Orders up 30%')
  expect(payload).toMatchObject({ title: 'Ordering app for a cafe', work_types: ['mobile_app'], is_active: true })

  await page.goto('/crm/deals/31/scope')
  await expect(page.getByTestId('case-study-3')).toContainText('Same industry')
  await page.getByTestId('case-study-copy-3').click()
  await expect(page.getByText('Case study copied', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Ordering app for a cafe\niOS and Android\nOrders up 30%\nhttps://example.com/work')
})

test('an Admin sets a day rate', async ({ page }) => {
  let payload: Record<string, unknown> = {}
  await open(page, '/admin/pipeline-config?tab=estimateRates', {
    'POST /estimate-roles': (route) => {
      payload = route.request().postDataJSON()
      return json(route, { id: 1, ...payload }, 201)
    },
  })
  await page.getByTestId('rate-add').click()
  await page.locator('input[data-cy="rate-name"]').fill('Developer')
  await page.locator('input[data-cy="rate-day-rate"]').fill('8000')
  await page.getByTestId('rate-save').click()
  await expect(page.getByTestId('rate-1')).toContainText('฿8,000.00 per day · no cost set')
  expect(payload).toEqual({ name: 'Developer', day_rate: 8000, day_cost: null, is_active: true })
})
