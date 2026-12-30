import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The record detail layout (CrmRecordDetailLayout) on Deal, Lead and Company:
// a read-only summary strip under the header, the right rail's Next step
// (Mark done) and Recent activity, the optional groups folded under "More
// details" while empty (and opened by a value or an error inside), and the
// Deal form's Expected Close Date rule past the qualifying stages.
const now = new Date()
const daysFromNow = (days: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12).toISOString()

const STAGES = ['Discovery', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null,
  default_probability: Math.min(100, i * 20), created_at: null,
}))
const TEAM = [{ id: 9, name: 'Nina Sales', role: 'Sales Rep', is_active: true }]
const DEAL = {
  id: 31, title: 'Factory Automation', value: 2400000, stage: 'Proposal', status: 'open', company_id: 1, contact_id: 1,
  assigned_to: 9, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 50, lost_reason: null, forecast_category: 'Pipeline', expected_close_date: null,
  stage_entered_at: daysFromNow(-4), created_at: daysFromNow(-30),
}
const COMPANY = {
  id: 1, name: 'Golden Grain', industry: 'Food', size: '', revenue_size: '', website: '', tags: [], notes: '', status: 'active',
  legal_name: null, address: null, tax_id: null, branch_code: null, postal_code: null, business_category: null, province: null,
  custom_fields: {}, registry: null, created_at: daysFromNow(-90), updated_at: daysFromNow(-1),
}
const CONTACT = { id: 1, name: 'Piya', company_id: 1, role_title: '', email: '', phone: '', tags: [], is_primary: true, created_at: daysFromNow(-90) }
const task = (id: number, related_type: string, related_id: number, title: string, due: number) => ({
  id, related_type, related_id, title, description: '', due_date: daysFromNow(due), status: 'pending', priority: 'medium', assigned_to: 9, created_at: daysFromNow(-5),
})
const activity = (id: number, related_type: string, related_id: number, subject: string, ago: number) => ({
  id, type: 'call', subject, notes: '', related_type, related_id, created_by: 'Nina Sales', created_at: daysFromNow(-ago),
})

test.describe('Deal detail layout', () => {
  let patches: Array<Record<string, unknown>>
  let toggles: number[]

  test.beforeEach(async ({ page }) => {
    patches = []
    toggles = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /admin/pipeline-stages': route => json(route, STAGES),
      'GET /team-members': route => json(route, TEAM),
      'GET /deals': route => json(route, [DEAL]),
      'GET /deals/31': route => json(route, DEAL),
      'GET /companies/1': route => json(route, COMPANY),
      'GET /contacts/1': route => json(route, CONTACT),
      'GET /tasks': route => json(route, [task(1, 'deal', 31, 'Send revised proposal', 2), task(2, 'deal', 31, 'Book site visit', 6)]),
      'GET /activities': route => json(route, [activity(1, 'deal', 31, 'Discovery call', 3), activity(2, 'deal', 31, 'Intro email', 8)]),
      'PATCH /tasks/1/toggle': async (route) => {
        toggles.push(1)
        await json(route, { ...task(1, 'deal', 31, 'Send revised proposal', 2), status: 'done' })
      },
      'PATCH /deals/31': async (route) => {
        const body = route.request().postDataJSON()
        patches.push(body)
        await json(route, { ...DEAL, ...body })
      },
    })
  })

  test('the summary strip and right rail show what needs doing next', async ({ page }) => {
    await page.goto('/crm/deals/31')
    const summary = page.getByTestId('record-summary')
    await expect(summary.getByTestId('summary-value')).toContainText('2,400,000.00')
    await expect(summary.getByTestId('summary-stage')).toContainText('Proposal')
    await expect(summary.getByTestId('summary-days-in-stage')).toHaveText('4 days in stage')
    await expect(summary.getByTestId('summary-close-date')).toContainText('No close date')
    await expect(summary.getByTestId('summary-owner')).toContainText('Nina Sales')
    await expect(summary.getByTestId('summary-next-task')).toContainText('Send revised proposal')
    await expect(summary.getByTestId('summary-next-task')).toContainText('Due in 2 days')
    await expect(summary.getByTestId('summary-last-activity')).toContainText('3 days ago')

    const rail = page.getByTestId('record-rail')
    const nextStep = rail.getByTestId('next-step-card')
    await expect(nextStep.getByTestId('next-step-task')).toContainText('Send revised proposal')
    await expect(nextStep).toContainText('1 more open task')
    await expect(rail.getByTestId('recent-activity-item')).toHaveCount(2)
    await expect(rail.getByTestId('recent-activity-item').first()).toContainText('Discovery call')
    await expect(rail.getByTestId('deal-linked-records')).toContainText('Golden Grain')

    // Mark done saves at once (Undo in the toast); the next one moves up.
    await nextStep.getByTestId('next-step-mark-done').click()
    await expect.poll(() => toggles).toEqual([1])
    await expect(nextStep.getByTestId('next-step-task')).toContainText('Book site visit')
    await expect(summary.getByTestId('summary-next-task')).toContainText('Book site visit')

    // The rail sits beside the Overview only.
    await rail.getByTestId('recent-activity-view-all').click()
    await expect(page).toHaveURL(/\/crm\/deals\/31\/activity$/)
    await expect(page.getByTestId('record-rail')).toHaveCount(0)
  })

  test('Business Unit and ad attribution fold under More details while empty', async ({ page }) => {
    await page.goto('/crm/deals/31')
    const toggle = page.getByTestId('more-details-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(toggle).toContainText('Business unit, ad campaign or post, UTM tracking')
    await expect(page.getByTestId('ad-attribution-fields')).toBeHidden()
    await toggle.click()
    await expect(page.getByTestId('ad-attribution-fields')).toBeVisible()
    await expect(page.getByTestId('ad-attribution-fields')).toContainText('Not from a post')
  })

  test('Expected Close Date is required past the qualifying stages', async ({ page }) => {
    await page.goto('/crm/deals/31')
    await expect(page.locator('input[name="title"]')).toHaveValue('Factory Automation')
    await page.getByTestId('deal-save').click()
    await expect(page.getByText('Set an expected close date: this deal is past the qualifying stages')).toBeVisible()
    expect(patches).toHaveLength(0)

    // Back in an early stage it's optional again.
    await page.locator('[role="combobox"]').filter({ hasText: 'Proposal' }).first().click()
    await page.getByRole('option', { name: 'Qualified' }).click()
    await page.getByTestId('deal-save').click()
    await expect.poll(() => patches.length).toBe(1)
    expect(patches[0]).toMatchObject({ stage: 'Qualified', expected_close_date: null })
    // The form's own fields only: Company, Contact and Channel aren't on it, so they're kept server-side.
    expect(patches[0]).not.toHaveProperty('company_id')
    expect(patches[0]).not.toHaveProperty('contact_id')
    expect(patches[0]).not.toHaveProperty('channel')
  })
})

test('a deal with its details set opens More details', async ({ page }) => {
  await signIn(page)
  const deal = { ...DEAL, business_unit: 'Project', expected_close_date: daysFromNow(20) }
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/pipeline-stages': route => json(route, STAGES),
    'GET /deals/31': route => json(route, deal),
  })
  await page.goto('/crm/deals/31')
  await expect(page.getByTestId('more-details-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('summary-close-date')).not.toContainText('No close date')
  // Nothing planned: the empty value is the way to add one.
  await expect(page.getByTestId('summary-add-task')).toHaveText('Add a task')
  await expect(page.getByTestId('next-step-empty')).toBeVisible()
})

test('Lead: summary strip, rail, and scoring facts under More details', async ({ page }) => {
  await signIn(page)
  const LEAD = {
    id: 7, name: 'Pim', status: 'Contacted', source: 'Website', company_id: null, assigned_to: 9, tags: [], position: 1,
    email: '', phone: '', line_id: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
    classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
    location: '', budget_identified: false, created_at: daysFromNow(-10),
  }
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-members': route => json(route, TEAM),
    'GET /leads/7': route => json(route, LEAD),
    'GET /tasks': route => json(route, [task(3, 'lead', 7, 'Call back', -1)]),
    'GET /activities': route => json(route, [activity(3, 'lead', 7, 'First call', 0)]),
  })
  await page.goto('/crm/leads/7')
  const summary = page.getByTestId('record-summary')
  await expect(summary.getByTestId('summary-status')).toContainText('Contacted')
  await expect(summary.getByTestId('lead-score-badge')).toContainText('18')
  await expect(summary.getByTestId('summary-owner')).toContainText('Nina Sales')
  await expect(summary.getByTestId('summary-source')).toContainText('Website')
  await expect(summary.getByTestId('summary-next-task')).toContainText('1 day overdue')
  await expect(summary.getByTestId('summary-last-activity')).toContainText('Today')
  await expect(summary.getByTestId('summary-age')).toContainText('10 days')
  await expect(page.getByTestId('record-rail').getByTestId('next-step-task')).toContainText('Call back')

  // Empty Business Unit, scoring facts and ad attribution: folded.
  const toggle = page.getByTestId('more-details-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('lead-scoring-fields')).toBeHidden()
  await toggle.click()
  await expect(page.getByTestId('lead-scoring-fields')).toBeVisible()
})

test('Company: summary strip, and an API error inside a closed More details opens it', async ({ page }) => {
  await signIn(page)
  const openDeal = { ...DEAL, value: 1500000 }
  const wonDeal = { ...DEAL, id: 32, title: 'Spare parts', stage: 'Won', status: 'won', value: 300000 }
  const company = { ...COMPANY }
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /companies/1': route => json(route, company),
    'GET /deals': route => json(route, [openDeal, wonDeal]),
    'GET /tasks': route => json(route, [task(4, 'company', 1, 'Quarterly review', 0)]),
    'GET /reports/outstanding-balance': route => json(route, [{ deal_id: 32, outstanding_amount: 120000 }, { deal_id: 99, outstanding_amount: 5000 }]),
    'PUT /companies/1': route => route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'invalid', fields: { legal_name: ['too_long'] } } }),
    }),
  })
  await page.goto('/crm/companies/1')
  const summary = page.getByTestId('record-summary')
  await expect(summary.getByTestId('summary-open-deals')).toContainText('1 · ฿1.5M')
  await expect(summary.getByTestId('summary-outstanding')).toContainText('120,000.00')
  await expect(summary.getByTestId('summary-last-contact')).toContainText('Never contacted')
  await expect(summary.getByTestId('summary-next-task')).toContainText('Due today')

  const toggle = page.getByTestId('more-details-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByLabel('Legal Name')).toBeHidden()
  await page.getByTestId('company-save').click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByLabel('Legal Name')).toBeVisible()
})

test('Contact: shared layout with company, open deals, last contact and the rail', async ({ page }) => {
  await signIn(page)
  const contact = { ...CONTACT, id: 5, name: 'Somchai', status: 'active', custom_fields: {} }
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /contacts/5': route => json(route, contact),
    'GET /companies/1': route => json(route, COMPANY),
    'GET /deals': route => json(route, [{ ...DEAL, contact_id: 5, value: 900000 }, { ...DEAL, id: 33, contact_id: 5, status: 'won', stage: 'Won' }]),
    'GET /tasks': route => json(route, [task(5, 'contact', 5, 'Send brochure', 1)]),
    'GET /activities': route => json(route, [activity(5, 'contact', 5, 'Met at expo', 70)]),
  })
  await page.goto('/crm/contacts/5')
  const summary = page.getByTestId('record-summary')
  await expect(summary.getByTestId('summary-company')).toContainText('Golden Grain')
  await expect(summary.getByTestId('summary-open-deals')).toContainText('1 · ฿900K')
  await expect(summary.getByTestId('summary-last-contact')).toContainText('days ago')
  await expect(summary.getByTestId('summary-next-task')).toContainText('Send brochure')
  await expect(summary.getByTestId('summary-next-task')).toContainText('Due tomorrow')

  const rail = page.getByTestId('record-rail')
  await expect(rail.getByTestId('next-step-task')).toContainText('Send brochure')
  await expect(rail.getByTestId('recent-activity-item')).toHaveCount(1)
  await expect(rail.getByTestId('contact-linked-deals')).toContainText('Factory Automation')
  await expect(page.getByTestId('contact-save')).toBeVisible()

  // The company opens its preview from the summary.
  await summary.getByTestId('summary-company-open').click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test.describe('Potential Customer detail', () => {
  const PROSPECT = {
    id: 8, name: 'Mali', company_id: null, email: '', phone: '', line_id: '', source: 'Website', status: 'Contacted',
    notes: '', assigned_to: 9, tags: [], converted_lead_id: null, business_unit: null, business_unit_item: null, position: 1,
    stage_entered_at: daysFromNow(-20), created_at: daysFromNow(-30),
  }
  const PROSPECT_STAGES = ['New', 'Contacted', 'Disqualified'].map((name, i) => ({
    id: i + 1, name, sort_order: i, is_active: true, is_disqualified_stage: name === 'Disqualified', stale_days: null, description: null, created_at: null,
  }))
  let puts: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    puts = []
    await signIn(page)
  })

  const mock = (page: import('@playwright/test').Page, prospect: Record<string, unknown>) => mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-members': route => json(route, TEAM),
    'GET /admin/prospect-stages': route => json(route, PROSPECT_STAGES),
    'GET /prospects/8': route => json(route, prospect),
    'GET /leads/70': route => json(route, { id: 70, name: 'Mali (Lead)', status: 'New', source: 'Website', company_id: null, tags: [], created_at: daysFromNow(-1) }),
    'GET /tasks': route => json(route, [task(6, 'prospect', 8, 'Call Mali', 0)]),
    'PUT /prospects/8': async (route) => {
      const body = route.request().postDataJSON()
      puts.push(body)
      await json(route, { ...prospect, ...body })
    },
  })

  test('summary strip, rail and More details', async ({ page }) => {
    await mock(page, PROSPECT)
    await page.goto('/crm/prospects/8')
    const summary = page.getByTestId('record-summary')
    await expect(summary.getByTestId('summary-status')).toContainText('Contacted')
    await expect(summary.getByTestId('summary-days-in-stage')).toContainText('20d')
    await expect(summary.getByTestId('summary-owner')).toContainText('Nina Sales')
    await expect(summary.getByTestId('summary-source')).toContainText('Website')
    await expect(summary.getByTestId('summary-next-task')).toContainText('Due today')
    await expect(summary.getByTestId('summary-converted-lead')).toHaveCount(0)
    await expect(page.getByTestId('record-rail').getByTestId('next-step-task')).toContainText('Call Mali')
    await expect(page.getByTestId('record-rail').getByTestId('prospect-attachments')).toBeVisible()

    const toggle = page.getByTestId('more-details-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByTestId('ad-attribution-fields')).toBeHidden()
  })

  test('a name needs 2 letters or digits, saved trimmed; "-" reads Unnamed', async ({ page }) => {
    await mock(page, { ...PROSPECT, name: '-' })
    await page.goto('/crm/prospects/8')
    await expect(page.getByRole('heading', { name: 'Unnamed' })).toBeVisible()
    await page.getByTestId('prospect-save').click()
    await expect(page.getByText('needs at least 2 letters or digits')).toBeVisible()
    expect(puts).toHaveLength(0)

    await page.locator('input[name="name"]').fill('  Mali S.  ')
    await page.getByTestId('prospect-save').click()
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0]).toMatchObject({ name: 'Mali S.' })
  })

  test('a converted one links to its Lead', async ({ page }) => {
    await mock(page, { ...PROSPECT, status: 'Converted', converted_lead_id: 70 })
    await page.goto('/crm/prospects/8')
    const link = page.getByTestId('summary-converted-lead-link')
    await expect(link).toHaveText('Mali (Lead)')
    await expect(page.getByTestId('summary-days-in-stage')).toHaveCount(0)
    await link.click()
    await expect(page).toHaveURL(/\/crm\/leads\/70$/)
  })
})

test('creating a Potential Customer named "-" is refused', async ({ page }) => {
  const posts: unknown[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'POST /prospects': async (route) => {
      posts.push(route.request().postDataJSON())
      await json(route, {}, 500)
    },
  })
  await page.goto('/crm/prospects/create')
  await page.locator('input[name="name"]').fill('-')
  await page.getByTestId('prospect-create-submit').click()
  await expect(page.getByText('needs at least 2 letters or digits')).toBeVisible()
  expect(posts).toHaveLength(0)
})
