import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { overviewFixture } from './fixtures/overview'

// Kanban boards on a phone: one swipeable lane at a time with stage chips, a
// "Move to" sheet, long-press drag, and the Overview Pipeline's expandable
// lanes.
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

const STAGES = ['Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'].map((name, i) => ({
  id: i + 1, name, sort_order: i, is_active: true, is_won_stage: name === 'Won', is_lost_stage: name === 'Lost', stale_days: null, created_at: null,
}))
const DEAL = {
  id: 31, title: 'Renewal Deal', value: 500000, stage: 'Qualified', status: 'open', company_id: 1, contact_id: 1,
  assigned_to: null, channel: 'Website', business_unit: null, business_unit_item: null, tags: [], position: 1,
  probability: 25, lost_reason: null, forecast_category: 'Commit', expected_close_date: '2030-01-01', created_at: new Date().toISOString(),
}

const openDeals = async (page: Page) => {
  const moves: Array<Record<string, unknown>> = []
  let stage = DEAL.stage
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/pipeline-stages': route => json(route, STAGES),
    'GET /deals': (route, url) => json(route, url.searchParams.get('stage') === stage ? [{ ...DEAL, stage }] : []),
    'GET /tasks': route => json(route, [{ id: 1, title: 'Call back', status: 'pending', due_date: '2030-01-01', related_type: 'deal', related_id: 31 }]),
    'PATCH /deals/31/stage': async (route) => {
      const body = route.request().postDataJSON()
      moves.push(body)
      stage = body.stage
      await json(route, { ...DEAL, stage })
    },
  })
  await page.goto('/crm/deals')
  await expect(page.getByTestId('pipeline-mobile-card-deal-31')).toBeVisible()
  return moves
}

test('lanes swipe sideways and a chip jumps to a lane', async ({ page }) => {
  await openDeals(page)
  const next = page.getByTestId('pipeline-mobile-column-Proposal')
  const chip = page.getByTestId('pipeline-chip-Negotiation')
  // The next lane peeks in at the right edge.
  expect((await next.boundingBox())!.x).toBeLessThan(390)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)

  await chip.click()
  await expect(chip).toHaveAttribute('aria-current', 'true')
  // It lands at the board's left edge.
  await expect.poll(async () => (await page.getByTestId('pipeline-mobile-column-Negotiation').boundingBox())!.x).toBeLessThan(40)
})

test('the Move to sheet moves a card', async ({ page }) => {
  const moves = await openDeals(page)
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await page.getByRole('dialog').getByTestId('pipeline-move-to-Proposal').click()
  await expect.poll(() => moves.map(m => m.stage)).toEqual(['Proposal'])
  await expect(page.getByTestId('pipeline-mobile-column-Proposal').getByTestId('pipeline-mobile-card-deal-31')).toBeVisible()
})

test('a card held and dragged to the next lane moves, without opening it', async ({ page }) => {
  const moves = await openDeals(page)
  const card = page.getByTestId('pipeline-mobile-card-deal-31')
  await card.scrollIntoViewIfNeeded()
  const from = (await card.boundingBox())!
  const to = (await page.getByTestId('pipeline-mobile-column-Proposal').boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: string, x?: number, y?: number) =>
    cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: x === undefined ? [] : [{ x, y: y! }] })

  const start = { x: from.x + 40, y: from.y + 30 }
  // Just inside the next lane's peek, clear of the edge auto-scroll zone.
  const end = { x: to.x + 8, y: start.y + 40 }
  await touch('touchStart', start.x, start.y)
  await page.waitForTimeout(450)
  for (let i = 1; i <= 12; i++) {
    await touch('touchMove', start.x + (end.x - start.x) * i / 12, start.y + (end.y - start.y) * i / 12)
    await page.waitForTimeout(40)
  }
  await page.waitForTimeout(150)
  await touch('touchEnd')

  await expect.poll(() => moves.map(m => m.stage)).toEqual(['Proposal'])
  await expect(page.getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1)
  await expect(page).toHaveURL(/\/crm\/deals$/)
})

test('a quick swipe on a card scrolls instead of dragging it', async ({ page }) => {
  const moves = await openDeals(page)
  const card = page.getByTestId('pipeline-mobile-card-deal-31')
  const box = (await card.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.synthesizeScrollGesture', { x: box.x + 200, y: box.y + 30, xDistance: -250, gestureSourceType: 'touch' })
  await expect(page.getByTestId('pipeline-chip-Proposal')).toHaveAttribute('aria-current', 'true')
  expect(moves).toEqual([])
})

test('Overview Pipeline lanes expand and collapse', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /pipeline/overview': route => json(route, overviewFixture()),
  })
  await page.goto('/crm/overview-pipeline?period=quarter')
  const toggles = page.getByTestId('overview-zone-deal').locator('[data-cy^="overview-lane-toggle-deal-"]')
  await expect(toggles.first()).toBeVisible()
  // One lane starts open; the rest are a list of headers.
  await expect(page.getByTestId('overview-zone-deal').locator('[aria-expanded="true"][data-cy^="overview-lane-toggle"]')).toHaveCount(1)

  const open = page.getByTestId('overview-zone-deal').locator('[aria-expanded="true"][data-cy^="overview-lane-toggle"]')
  await open.click()
  await expect(page.getByTestId('overview-zone-deal').locator('[data-cy^="overview-card-"]:visible')).toHaveCount(0)
  await toggles.first().click()
  await expect(toggles.first()).toHaveAttribute('aria-expanded', 'true')
})
