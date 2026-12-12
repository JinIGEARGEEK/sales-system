import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Lead statuses are Admin-configurable (Pipeline Config → Leads): an added
// status shows up as a Leads list pill and in the inline status select, and
// an Admin gets a shortcut from the pills to where they're managed.
const now = new Date().toISOString()
const stage = (id: number, name: string, sortOrder: number, flags: Record<string, boolean> = {}) => ({
  id, name, sort_order: sortOrder, is_active: true, is_qualified_stage: false, is_disqualified_stage: false,
  is_parked_stage: false, stale_days: null, description: null, created_at: now, ...flags,
})
const STAGES = [
  stage(1, 'New', 0),
  stage(2, 'Contacted', 1),
  stage(6, 'Proposal', 2),
  stage(3, 'Qualified', 3, { is_qualified_stage: true }),
  stage(4, 'Nurturing', 4, { is_parked_stage: true }),
  stage(5, 'Disqualified', 5, { is_disqualified_stage: true }),
]
const LEAD = { id: 41, name: 'Walk-in Lead', status: 'New', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1, classification: 'none', score: 0, created_at: now }

test('an Admin-added status is a pill and a status choice, with a shortcut to manage them', async ({ page }) => {
  const patches: unknown[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/lead-stages': route => json(route, STAGES),
    'GET /leads': route => json(route, [LEAD]),
    'GET /leads/status-counts': route => json(route, { New: 1, Proposal: 4 }),
    'PATCH /leads/41/status': async (route) => {
      patches.push(route.request().postDataJSON())
      await json(route, { ...LEAD, status: 'Proposal' })
    },
  })
  await page.goto('/crm/leads')

  const pill = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) })
  await expect(pill('Proposal')).toContainText('4')
  await expect(pill('All Status')).toContainText('5')

  await page.locator('[data-cy="lead-status-select-41"]:visible').click()
  await page.getByRole('option', { name: 'Proposal' }).click()
  await expect.poll(() => patches).toEqual([{ status: 'Proposal' }])

  await page.getByTestId('lead-status-manage').click()
  await expect(page).toHaveURL(/\/admin\/pipeline-config\?tab=leads/)
  await expect(page.getByTestId('lead-stages-panel')).toContainText('Proposal')
})

test('an Admin adds a status with a meaning in Pipeline Config', async ({ page }) => {
  const posts: Record<string, unknown>[] = []
  let stages = STAGES.filter(s => s.id !== 6)
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/lead-stages': route => json(route, stages),
    'POST /admin/lead-stages': async (route) => {
      const body = route.request().postDataJSON()
      posts.push(body)
      const created = stage(7, body.name, body.sort_order, { is_parked_stage: body.is_parked_stage })
      stages = [...stages, created]
      await json(route, created, 201)
    },
  })
  await page.goto('/admin/pipeline-config?tab=leads')
  const panel = page.getByTestId('lead-stages-panel')
  await expect(panel).toContainText('Nurturing')

  await page.getByTestId('lead-stage-add').click()
  const dialog = page.getByRole('dialog', { name: 'Add Lead Status' })
  await dialog.locator('input[name="name"]').fill('On hold')
  // No order input: a new status goes after the last one (5), and is
  // moved by dragging it in the list.
  await dialog.getByRole('radio', { name: 'Parked' }).check()
  await dialog.getByTestId('lead-stage-save').click()

  await expect(page.getByText('Lead status saved', { exact: true })).toBeVisible()
  expect(posts).toEqual([{
    name: 'On hold', sort_order: 6, is_active: true,
    is_qualified_stage: false, is_parked_stage: true, is_disqualified_stage: false,
    stale_days: null, description: null,
  }])
  await expect(panel).toContainText('On hold')
})
