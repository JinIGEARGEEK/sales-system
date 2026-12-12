import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The Lead detail page (2026-12-12 rework): the status stepper (Disqualified
// asks why), the Sales Ready toggle (one key, unsaved edits untouched), the
// converted and read-only states, Convert's pre-check, the tabs, and the
// possible-duplicate note. Lead statuses come from the seeded defaults
// (GET /admin/lead-stages answers an empty list here).
const now = new Date()
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()

const TEAM = [{ id: 9, name: 'Nina Sales', role: 'Sales Rep', is_active: true }]
const LEAD = {
  id: 7, name: 'Pim', status: 'Contacted', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1,
  email: 'pim@example.com', phone: '', line_id: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
  classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
  location: '', budget_identified: false, disqualified_reason: null, stage_entered_at: daysAgo(3), created_at: daysAgo(5),
}

type Calls = { patches: Array<Record<string, unknown>>, statusPatches: Array<Record<string, unknown>> }

const mock = async (page: Page, lead: Record<string, unknown>, extra: Parameters<typeof mockApi>[1] = {}, me = ADMIN): Promise<Calls> => {
  const calls: Calls = { patches: [], statusPatches: [] }
  let current = { ...lead }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, me),
    'GET /team-members': route => json(route, TEAM),
    'GET /leads/7': route => json(route, current),
    'PATCH /leads/7': async (route) => {
      const body = route.request().postDataJSON()
      calls.patches.push(body)
      current = { ...current, ...body }
      await json(route, current)
    },
    'PATCH /leads/7/status': async (route) => {
      const body = route.request().postDataJSON()
      calls.statusPatches.push(body)
      current = { ...current, status: body.status, disqualified_reason: body.disqualified_reason ?? null }
      await json(route, current)
    },
    ...extra,
  })
  return calls
}

test('the status stepper asks why before Disqualified and shows the reason', async ({ page }) => {
  const calls = await mock(page, LEAD)
  await page.goto('/crm/leads/7')
  const stepper = page.getByTestId('lead-status-stepper')
  await expect(stepper.getByTestId('lead-status-step-Contacted')).toHaveAttribute('aria-current', 'step')

  // Cancel moves nothing.
  await stepper.getByTestId('lead-status-step-Disqualified').click()
  const dialog = page.getByRole('dialog', { name: 'Why is this lead disqualified?' })
  await dialog.getByTestId('lead-disqualify-cancel').click()
  await expect(dialog).toBeHidden()
  expect(calls.statusPatches).toHaveLength(0)

  await stepper.getByTestId('lead-status-step-Disqualified').click()
  await expect(dialog.getByTestId('lead-disqualify-confirm')).toBeDisabled()
  await dialog.getByTestId('lead-disqualify-reason').click()
  await page.getByRole('option', { name: 'No budget' }).click()
  await dialog.getByTestId('lead-disqualify-confirm').click()

  await expect.poll(() => calls.statusPatches).toEqual([{ status: 'Disqualified', disqualified_reason: 'no_budget' }])
  await expect(page.getByTestId('summary-disqualified-reason')).toHaveText('· No budget')
  // A Disqualified Lead can't be converted.
  await expect(page.getByTestId('lead-convert')).toHaveCount(0)
})

test('Nurturing offers a revisit task for the Lead\'s owner', async ({ page }) => {
  const tasks: Array<Record<string, unknown>> = []
  const calls = await mock(page, { ...LEAD, assigned_to: 9 }, {
    'POST /tasks': async (route) => {
      const body = route.request().postDataJSON()
      tasks.push(body)
      await json(route, { id: 50, status: 'pending', created_at: new Date().toISOString(), ...body }, 201)
    },
  })
  await page.goto('/crm/leads/7')
  await page.getByTestId('lead-status-step-Nurturing').click()
  const dialog = page.getByRole('dialog', { name: 'Come back to "Pim" later?' })
  await expect(dialog.getByRole('textbox', { name: 'Task' })).toHaveValue('Revisit Pim')
  await dialog.getByTestId('lead-nurture-confirm').click()
  await expect.poll(() => calls.statusPatches).toEqual([{ status: 'Nurturing' }])
  await expect.poll(() => tasks.length).toBe(1)
  expect(tasks[0]).toMatchObject({ related_type: 'lead', related_id: 7, title: 'Revisit Pim', assigned_to: 9 })
})

test('Mark Sales Ready sends only the mark and leaves unsaved edits alone', async ({ page }) => {
  const calls = await mock(page, LEAD)
  await page.goto('/crm/leads/7')
  await page.locator('input[name="name"]').fill('Pim Kasem')
  const bar = page.getByTestId('form-save-bar')
  await expect(bar.getByTestId('form-save-bar-dirty')).toBeVisible()

  await page.getByTestId('lead-mark-sales-ready').click()
  await expect.poll(() => calls.patches).toEqual([{ sales_ready: true }])
  await expect(page.getByTestId('lead-unmark-sales-ready')).toHaveAttribute('aria-pressed', 'true')
  // The edit is still there, still unsaved.
  await expect(page.locator('input[name="name"]')).toHaveValue('Pim Kasem')
  await expect(bar.getByTestId('form-save-bar-dirty')).toBeVisible()
})

test('a converted Lead points to its Deal and stops offering Lead actions', async ({ page }) => {
  const deal = { id: 31, title: 'Pim: Website', value: 0, stage: 'Discovery', status: 'open', company_id: 1, contact_id: 1, created_at: daysAgo(1), tags: [] }
  await mock(page, { ...LEAD, status: 'Qualified', converted_deal_id: 31 }, { 'GET /deals/31': route => json(route, deal) })
  await page.goto('/crm/leads/7')
  const banner = page.getByTestId('lead-converted-banner')
  await expect(banner).toContainText('Converted to the deal "Pim: Website"')
  await expect(banner.getByRole('link', { name: 'Open deal' })).toHaveAttribute('href', '/crm/deals/31')
  await expect(page.getByTestId('lead-view-deal')).toBeVisible()
  await expect(page.getByTestId('lead-convert')).toHaveCount(0)
  await expect(page.getByTestId('lead-mark-sales-ready')).toHaveCount(0)
  await expect(page.getByTestId('lead-status-step-New')).toBeDisabled()
})

test('a read-only viewer sees the values without editable inputs', async ({ page }) => {
  await mock(page, LEAD, {}, { ...ADMIN, role: 'Operation' })
  await page.goto('/crm/leads/7')
  await expect(page.getByTestId('lead-read-only')).toBeVisible()
  await expect(page.locator('input[name="name"]')).toBeDisabled()
  await expect(page.getByTestId('form-save-bar')).toHaveCount(0)
  await expect(page.getByTestId('activity-composer')).toHaveCount(0)
  await expect(page.getByTestId('lead-status-step-New')).toBeDisabled()
  // More details still opens.
  await page.getByTestId('more-details-toggle').click()
  await expect(page.getByTestId('lead-scoring-fields')).toBeVisible()
})

test('Convert checks what the Deal will start with, and Fix goes to the field', async ({ page }) => {
  await mock(page, LEAD)
  await page.goto('/crm/leads/7')
  await page.getByTestId('lead-convert').click()
  const dialog = page.getByRole('dialog', { name: 'Convert to Deal' })
  await expect(dialog.getByTestId('lead-convert-check-contact')).toHaveAttribute('data-state', 'ok')
  await expect(dialog.getByTestId('lead-convert-check-owner')).toHaveAttribute('data-state', 'warning')

  await dialog.getByTestId('lead-convert-fix-owner').click()
  await expect(dialog).toBeHidden()

  await page.getByTestId('lead-convert').click()
  await dialog.getByTestId('lead-convert-continue').click()
  await expect(page).toHaveURL(/\/crm\/deals\/create\?lead_id=7$/)
})

test('tabs: the rail\'s View all goes to Activity, with the signals beside it', async ({ page }) => {
  await mock(page, LEAD, {
    'GET /activities': route => json(route, [{ id: 3, type: 'call', subject: 'First call', notes: 'Intro', related_type: 'lead', related_id: 7, created_by: 'Nina Sales', created_at: daysAgo(4) }]),
  })
  await page.goto('/crm/leads/7')
  await expect(page.getByTestId('summary-age-contact')).toHaveText('1st contact: 1 day')
  await page.getByTestId('recent-activity-view-all').click()
  await expect(page).toHaveURL(/tab=activity/)
  await expect(page.getByTestId('lead-events-card')).toBeVisible()
  await expect(page.getByTestId('record-rail')).toHaveCount(0)
  await expect(page.locator('#lead-tab-activity')).toBeFocused()
})

test('other records with the same email show as a possible duplicate', async ({ page }) => {
  // Contact 30 is at the Lead's own company (made with it when a Potential
  // Customer was converted): this person, not a duplicate.
  await mock(page, { ...LEAD, company_id: 4 }, {
    'GET /leads/7/duplicates': route => json(route, {
      leads: [{ id: 12, name: 'Pim K.', email: 'pim@example.com', phone: '', status: 'New', converted_deal_id: null, matched: ['email'] }],
      contacts: [{ id: 30, name: 'Pim', company_id: 4, email: 'pim@example.com', phone: '', matched: ['email'] }],
    }),
  })
  await page.goto('/crm/leads/7')
  const note = page.getByTestId('lead-duplicates')
  await expect(note).toContainText('Possible duplicate: 1 record has the same email or phone')
  await expect(note.getByTestId('lead-duplicate-lead-12')).toHaveAttribute('href', '/crm/leads/12')
  await expect(note).toContainText('Lead · New · same email')
  await expect(note.getByTestId('lead-duplicate-contact-30')).toHaveCount(0)
})
