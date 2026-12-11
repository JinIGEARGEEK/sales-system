import { expect, test, type Route } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Deals Kanban money and follow-up cues: each lane shows its total and
// weighted value (marked "of N loaded" while more cards are left to load),
// open deal cards show their close date, days in stage (stale chip) and next
// task, and moving an open deal forward without a close date / open task asks
// "Keep this deal moving" first: Save moves it, then saves the close date
// (full-record PUT) and the task; Cancel moves nothing.
const STAGES = ['Discovery', 'Qualified', 'Proposal Sent', 'Negotiation', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null, created_at: null,
}))

const daysFromNow = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(12, 0, 0, 0)
  return d.toISOString()
}

const BASE = {
  company_id: 1, contact_id: 1, assigned_to: 5, channel: 'Website', business_unit: null, business_unit_item: null, tags: [],
  lost_reason: null, forecast_category: 'Pipeline', status: 'open', created_at: daysFromNow(-120),
}
// No close date, 100 days in Qualified (stale), no open task.
const STALLED = { ...BASE, id: 31, title: 'Stalled Deal', stage: 'Qualified', value: 1_000_000, probability: 50, position: 1, expected_close_date: null, stage_entered_at: daysFromNow(-100) }
// Closes in 5 days, 2 days in stage, has a task.
const HEALTHY = { ...BASE, id: 32, title: 'Healthy Deal', stage: 'Qualified', value: 400_000, probability: 25, position: 2, expected_close_date: daysFromNow(5), stage_entered_at: daysFromNow(-2) }
// One of 41 in Negotiation: the lane has more to load.
const BIG = { ...BASE, id: 35, title: 'Big Deal', stage: 'Negotiation', value: 2_400_000, probability: 80, position: 1, expected_close_date: daysFromNow(-3), stage_entered_at: daysFromNow(-1) }

const page1 = (route: Route, data: unknown[], total = data.length) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data, page: 1, per_page: 40, total, total_page: Math.ceil(total / 40) || 1 }) })

test.describe('Deals Kanban follow-up', () => {
  let calls: string[]
  let stageMoves: Array<Record<string, unknown>>
  let puts: Array<Record<string, unknown>>
  let tasks: Array<Record<string, unknown>>
  let deals: Record<number, Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    calls = []
    stageMoves = []
    puts = []
    tasks = []
    deals = { 31: { ...STALLED }, 32: { ...HEALTHY }, 35: { ...BIG } }
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /admin/pipeline-stages': route => json(route, STAGES),
      'GET /deals': (route, url) => {
        const stage = url.searchParams.get('stage')
        const inStage = Object.values(deals).filter(d => d.stage === stage)
        return page1(route, inStage, stage === 'Negotiation' ? 41 : inStage.length)
      },
      'GET /tasks': (route, url) => {
        // The per-deal check before a move: deal 32 has one, 31 none.
        if (url.searchParams.get('related_id')) return page1(route, [])
        return json(route, [{ id: 90, related_type: 'deal', related_id: 32, title: 'Send revised proposal', description: '', due_date: daysFromNow(2), status: 'pending', priority: 'medium', assigned_to: 5, created_at: daysFromNow(-1) }])
      },
      'PATCH /deals/31/stage': async (route) => {
        const body = route.request().postDataJSON()
        calls.push('stage')
        stageMoves.push(body)
        deals[31] = { ...deals[31], stage: body.stage, stage_entered_at: new Date().toISOString() }
        await json(route, deals[31])
      },
      'PATCH /deals/32/stage': async (route) => {
        const body = route.request().postDataJSON()
        calls.push('stage')
        stageMoves.push(body)
        deals[32] = { ...deals[32], stage: body.stage }
        await json(route, deals[32])
      },
      'PUT /deals/31': async (route) => {
        const body = route.request().postDataJSON()
        calls.push('put')
        puts.push(body)
        deals[31] = { ...deals[31], ...body }
        await json(route, deals[31])
      },
      'POST /tasks': async (route) => {
        const body = route.request().postDataJSON()
        calls.push('task')
        tasks.push(body)
        await json(route, { id: 91, status: 'pending', created_at: new Date().toISOString(), ...body })
      },
      'GET /companies/1': route => json(route, { id: 1, name: 'Acme Co', tags: [], status: 'active', created_at: new Date().toISOString() }),
    })
    await page.goto('/crm/deals')
    await expect(page.getByTestId('pipeline-card-deal-31')).toBeVisible()
  })

  test('lanes show total and weighted value, marked when only part is loaded', async ({ page }) => {
    await expect(page.getByTestId('pipeline-column-Qualified').getByTestId('pipeline-lane-total-Qualified')).toHaveText('฿1.4M · weighted ฿600K')
    await expect(page.getByTestId('pipeline-column-Negotiation').getByTestId('pipeline-lane-total-Negotiation')).toHaveText(/฿2\.4M · weighted ฿1\.9M\s*Totals of the 1 loaded/)
    // Leads-only and empty lanes carry no figure (the hidden phone layout
    // repeats every lane header, so count across both).
    await expect(page.getByTestId('pipeline-lane-total-Discovery')).toHaveCount(0)
  })

  test('open deal cards show close date, days in stage and next step', async ({ page }) => {
    const stalled = page.getByTestId('pipeline-card-deal-31')
    await expect(stalled.getByTestId('deal-card-close-31')).toHaveText('No close date')
    await expect(stalled.getByTestId('stage-age-chip-stale')).toHaveText('Stale · 100d in stage')
    await expect(stalled.getByTestId('deal-card-no-next-task-31')).toHaveText('No next step')

    const healthy = page.getByTestId('pipeline-card-deal-32')
    await expect(healthy.getByTestId('deal-card-close-32')).toHaveText('Closes in 5d')
    await expect(healthy.getByTestId('stage-age-chip')).toHaveText('2d in stage')
    await expect(healthy.getByTestId('deal-card-next-task-32')).toContainText('Send revised proposal')
    await expect(healthy.getByTestId('deal-card-next-task-32')).toContainText('in 2d')

    await expect(page.getByTestId('pipeline-card-deal-35').getByTestId('deal-card-close-35')).toHaveText('Close date 3d ago')
  })

  test('moving forward without a close date asks first; Save moves, then saves the date and the task', async ({ page }) => {
    await page.getByTestId('pipeline-card-deal-31').hover()
    await page.getByTestId('pipeline-move-deal-31').click()
    await page.getByRole('menuitem', { name: 'Move to Proposal Sent' }).click()

    const dialog = page.getByRole('dialog', { name: 'Keep this deal moving' })
    await expect(dialog).toBeVisible()
    expect(calls).toHaveLength(0)

    // Past the first qualifying stage the close date is required.
    await dialog.getByTestId('follow-up-save').click()
    await expect(dialog).toBeVisible()
    expect(calls).toHaveLength(0)

    await dialog.getByTestId('follow-up-close-2w').click()
    await dialog.locator('input[data-cy="follow-up-task-title"]').fill('Call to review the proposal')
    await dialog.getByTestId('follow-up-save').click()
    await expect(dialog).toBeHidden()

    await expect.poll(() => calls).toEqual(['stage', 'put', 'task'])
    expect(stageMoves[0]).toMatchObject({ stage: 'Proposal Sent' })
    // Full-record PUT: the rest of the deal goes along unchanged.
    expect(puts[0]).toMatchObject({ title: 'Stalled Deal', value: 1_000_000, stage: 'Proposal Sent', probability: 50, assigned_to: 5, channel: 'Website' })
    const due = new Date(String(puts[0]!.expected_close_date))
    const inTwoWeeks = new Date()
    inTwoWeeks.setDate(inTwoWeeks.getDate() + 14)
    expect(due.toDateString()).toBe(inTwoWeeks.toDateString())
    expect(tasks[0]).toMatchObject({ related_type: 'deal', related_id: 31, title: 'Call to review the proposal', assigned_to: 5 })

    const moved = page.getByTestId('pipeline-column-Proposal Sent').getByTestId('pipeline-card-deal-31')
    await expect(moved).toBeVisible()
    await expect(moved.getByTestId('deal-card-close-31')).toHaveText('Closes in 14d')
    await expect(moved.getByTestId('deal-card-next-task-31')).toContainText('Call to review the proposal')
  })

  test('Cancel leaves the deal where it was', async ({ page }) => {
    await page.getByTestId('pipeline-card-deal-31').dragTo(page.getByTestId('pipeline-column-Negotiation'))
    const dialog = page.getByRole('dialog', { name: 'Keep this deal moving' })
    await expect(dialog).toBeVisible()
    await dialog.getByTestId('follow-up-cancel').click()
    await expect(dialog).toBeHidden()
    expect(calls).toHaveLength(0)
    await expect(page.getByTestId('pipeline-column-Qualified').getByTestId('pipeline-card-deal-31')).toBeVisible()
  })

  test('a deal with a close date and an open task moves without asking', async ({ page }) => {
    await page.getByTestId('pipeline-card-deal-32').dragTo(page.getByTestId('pipeline-column-Negotiation'))
    await expect.poll(() => stageMoves.length).toBe(1)
    expect(stageMoves[0]).toMatchObject({ stage: 'Negotiation' })
    await expect(page.getByRole('dialog', { name: 'Keep this deal moving' })).toHaveCount(0)
    await expect(page.getByTestId('pipeline-column-Negotiation').getByTestId('pipeline-card-deal-32')).toBeVisible()
  })
})
