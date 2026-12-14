import { expect, test, type Page } from '@playwright/test'
import { ADMIN, fillOutcomeReview, json, mockApi, signIn } from './support'
import { overviewFixture } from './fixtures/overview'

// The toast's Undo action. Not getByRole: while the panel (a modal
// slideover) is open, everything outside it (the toaster included) is
// aria-hidden, so a role query would never find it and a "no Undo"
// assertion would pass vacuously.
const undoButton = (page: Page) => page.locator('button', { hasText: /^Undo$/ })

// Smoke test for the Overview Pipeline page (FR-CRM-123): it renders every
// lane kind from the API, uses the API's exact highlight counts, highlights
// slips, asks for a loss reason, and routes "other"-lane cards to the stage
// picker.
test.describe('Overview Pipeline', () => {
  let stageMoves: Array<{ id: string, body: Record<string, unknown> }>
  let tasks: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    stageMoves = []
    tasks = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /pipeline/overview': route => json(route, overviewFixture()),
      'GET /admin/pipeline-stages': route => json(route, [
        { id: 1, name: 'Qualified', sort_order: 1, is_active: true, is_won_stage: false, is_lost_stage: false, stale_days: null, created_at: null },
        { id: 2, name: 'Negotiation', sort_order: 2, is_active: true, is_won_stage: false, is_lost_stage: false, stale_days: 30, created_at: null },
        { id: 3, name: 'Won', sort_order: 3, is_active: true, is_won_stage: true, is_lost_stage: false, stale_days: null, created_at: null },
        { id: 4, name: 'Lost', sort_order: 4, is_active: true, is_won_stage: false, is_lost_stage: true, stale_days: null, created_at: null },
      ]),
      'PATCH /deals/21/stage': async (route) => {
        const body = route.request().postDataJSON()
        stageMoves.push({ id: '21', body })
        await json(route, { id: 21, company_id: 1, assigned_to: null, title: 'Slipping Deal', stage: body.stage, status: body.stage === 'Won' ? 'won' : body.stage === 'Lost' ? 'lost' : 'open', created_at: new Date().toISOString() })
      },
      'POST /tasks': async (route) => {
        const body = route.request().postDataJSON()
        tasks.push(body)
        await json(route, { id: 77, status: 'pending', created_at: new Date().toISOString(), ...body })
      },
    })
    await page.goto('/crm/overview-pipeline?period=quarter')
    await expect(page.getByTestId('overview-zone-deal')).toBeVisible()
  })

  // The page is all board: no summary strip, highlight bar or stale banner
  // above it (removed 2026-12-02 to give the lanes the space).
  test('renders every lane kind straight under the filters', async ({ page }) => {
    await expect(page.locator('[data-cy="overview-lane-prospect-other"]')).toBeVisible()
    await expect(page.locator('[data-cy="overview-lane-prospect-other"]')).toContainText('Blank Status Prospect')
    await expect(page.locator('[data-cy="overview-lane-lead-Converted"]')).toContainText('Converted Lead')
    await expect(page.locator('[data-cy="overview-card-deal-21"]')).toContainText('Slipped back')
    await expect(page.getByTestId('overview-summary')).toHaveCount(0)
    await expect(page.getByTestId('overview-toolbar')).toHaveCount(0)
    await expect(page.getByTestId('overview-stale-alert')).toHaveCount(0)
  })

  test('the zone rail jumps between zones and the title collapses its zone', async ({ page }) => {
    await page.getByTestId('overview-zone-tab-deal').click()
    await expect(page.getByTestId('overview-zone-tab-deal')).toHaveAttribute('aria-current', 'true')

    const toggle = page.getByTestId('overview-zone-toggle-lead')
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.locator('[data-cy="overview-lane-lead-Converted"]')).toHaveCount(0)
    // The rail expands a collapsed zone before scrolling to it.
    await page.getByTestId('overview-zone-tab-lead').click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  })

  // Compact view: all three zones stacked, counts + one company line per
  // record; a line opens the same side panel; the choice is remembered.
  test('the compact view shows every zone with counts and company lines', async ({ page }) => {
    await page.getByTestId('overview-view-list').click()
    const compactView = page.getByTestId('overview-compact')
    await expect(compactView).toBeVisible()
    await expect(page.getByTestId('overview-zone-deal')).toHaveCount(0)
    for (const zone of ['prospect', 'lead', 'deal']) {
      await expect(page.getByTestId(`overview-compact-zone-${zone}`)).toBeVisible()
    }
    const qualified = page.locator('[data-cy="overview-compact-lane-deal-Qualified"]')
    await expect(qualified.getByTestId('overview-compact-count')).toHaveText('1')
    const line = qualified.getByTestId('overview-compact-line').first()
    await expect(line).toHaveText('Acme Corp')
    await expect(line).toHaveAttribute('title', 'Acme Corp · Slipping Deal')
    await line.click()
    await expect(page.getByRole('dialog').filter({ hasText: 'Slipping Deal' })).toBeVisible()

    await page.reload()
    await expect(page.getByTestId('overview-compact')).toBeVisible()
    await page.getByTestId('overview-view-kanban').click()
    await expect(page.getByTestId('overview-zone-deal')).toBeVisible()
  })

  test('moving a Deal to Lost asks the outcome review and sends it', async ({ page }) => {
    await page.locator('[data-cy="overview-card-deal-21"]').click()
    // InputSelect puts data-cy on both its field wrapper and the combobox itself.
    await page.locator('[role="combobox"][data-cy="overview-panel-stage"]').click()
    await page.getByRole('option', { name: 'Lost', exact: true }).click()

    const dialog = page.getByRole('dialog', { name: /Why did we lose this deal/ })
    await expect(dialog).toBeVisible()
    await fillOutcomeReview(page, dialog, { reason: 'Competitor relationship', competitor: 'Rival Co' })

    await expect.poll(() => stageMoves.length).toBe(1)
    expect(stageMoves[0]!.body).toMatchObject({ stage: 'Lost', lost_reason: 'competitor', outcome_review: { primary_reason: 'competitor_relationship', competitor_name: 'Rival Co' } })
    // An ordinary move can be undone (unlike a move into Won, below).
    await expect(undoButton(page)).toBeVisible()
  })

  // The hand-off (kickoff task + Create Project) can't be unwound by moving
  // the stage back, so a move into Won offers no Undo.
  test('moving a Deal to Won runs the hand-off and offers no Undo', async ({ page }) => {
    await page.locator('[data-cy="overview-card-deal-21"]').click()
    await page.locator('[role="combobox"][data-cy="overview-panel-stage"]').click()
    await page.getByRole('option', { name: 'Won', exact: true }).click()
    await fillOutcomeReview(page, page.getByRole('dialog', { name: /Why did we win this deal/ }), { reason: 'Fast response' })

    await expect.poll(() => stageMoves.length).toBe(1)
    expect(stageMoves[0]!.body).toMatchObject({ stage: 'Won', outcome_review: { primary_reason: 'fast_response' } })
    await expect.poll(() => tasks.length).toBe(1)
    expect(tasks[0]).toMatchObject({ related_type: 'deal', related_id: 21, title: 'Schedule kickoff call' })
    await expect(page.getByRole('dialog', { name: 'Create Project from this Deal?' })).toBeVisible()
    await expect(page.getByText('Moved to Won', { exact: true })).toBeVisible()
    await expect(undoButton(page)).toHaveCount(0)
  })

  test('an "other" lane card opens with a stage picker and an explanation', async ({ page }) => {
    await page.locator('[data-cy="overview-card-prospect-2"]').click()
    const panel = page.getByRole('dialog')
    await expect(panel).toContainText('isn’t one of the active stages')
    await expect(panel.locator('[role="combobox"][data-cy="overview-panel-stage"]')).toContainText('Pick a stage')
  })
})

// A Potential Customer saved as "-" (before the name rule) reads "Unnamed".
test('a card with no real name reads Unnamed', async ({ page }) => {
  const fixture = overviewFixture()
  const prospectZone = fixture.zones.find((z: { key: string }) => z.key === 'prospect')!
  prospectZone.lanes[0]!.cards[0]!.name = '-'
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /pipeline/overview': route => json(route, fixture),
  })
  await page.goto('/crm/overview-pipeline?period=quarter')
  const card = page.locator('[data-cy="overview-card-prospect-1"]')
  await expect(card.locator('p').first()).toHaveText('Unnamed')
})
