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

// Deal 31 first, then more deals to fill its lane, and one in Negotiation.
const deals = (extra: number) => [
  { ...DEAL },
  ...Array.from({ length: extra }, (_, i) => ({ ...DEAL, id: 32 + i, title: `Deal ${32 + i}`, position: 2 + i })),
  { ...DEAL, id: 60, title: 'Talks', stage: 'Negotiation', position: 1 },
]

const openDeals = async (page: Page, { extra = 0, delay = 0, fail = false } = {}) => {
  const moves: Array<Record<string, unknown>> = []
  const items = deals(extra)
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/pipeline-stages': route => json(route, STAGES),
    'GET /deals': (route, url) => json(route, items.filter(deal => deal.stage === url.searchParams.get('stage'))),
    'GET /deals/60': route => json(route, items.at(-1)),
    'GET /tasks': route => json(route, items.map(deal => ({ id: deal.id, title: 'Call back', status: 'pending', due_date: '2030-01-01', related_type: 'deal', related_id: deal.id }))),
    'PATCH /deals/31/stage': async (route) => {
      const body = route.request().postDataJSON()
      moves.push(body)
      await new Promise(resolve => setTimeout(resolve, delay))
      if (fail) {
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INTERNAL', message: 'Move failed' } }) })
        return
      }
      Object.assign(items[0]!, body)
      await json(route, items[0])
    },
  })
  await page.goto('/crm/deals')
  await expect(page.locator('[data-cy="pipeline-mobile-card-deal-31"], [data-cy="pipeline-card-deal-31"]')).toBeVisible()
  return moves
}

const lane = (page: Page, stage: string) => page.getByTestId(`pipeline-mobile-column-${stage}`)
const card = (page: Page, id = 31) => page.getByTestId(`pipeline-mobile-card-deal-${id}`)

// Sends raw touch events, once the lanes can be dragged: SortableJS loads after
// the board shows and tags each lane when it's bound.
const touchscreen = async (page: Page) => {
  await expect.poll(() => page.locator('[data-drag-lane]').evaluateAll(lanes => lanes.length > 0 && lanes.every(el => Object.keys(el).some(key => key.startsWith('Sortable'))))).toBe(true)
  const cdp = await page.context().newCDPSession(page)
  return (type: 'touchStart' | 'touchMove' | 'touchEnd', point?: { x: number, y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ x: point.x, y: point.y }] : [] })
}

// Holds a finger on the first point until the card lifts, then visits the
// others, resting `rest` ms at each.
const holdAndDrag = async (page: Page, points: Array<{ x: number, y: number, rest?: number }>) => {
  const touch = await touchscreen(page)
  let at = points[0]!
  await touch('touchStart', at)
  await page.waitForTimeout(450)
  for (const to of points.slice(1)) {
    for (let i = 1; i <= 12; i++) {
      await touch('touchMove', { x: at.x + (to.x - at.x) * i / 12, y: at.y + (to.y - at.y) * i / 12 })
      await page.waitForTimeout(30)
    }
    await page.waitForTimeout(to.rest ?? 200)
    at = to
  }
  await touch('touchEnd')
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
  const from = (await card(page).boundingBox())!
  const to = (await lane(page, 'Proposal').boundingBox())!
  // Just inside the next lane's peek.
  await holdAndDrag(page, [{ x: from.x + 40, y: from.y + 30 }, { x: to.x + 8, y: from.y + 70 }])

  await expect.poll(() => moves.map(m => m.stage)).toEqual(['Proposal'])
  await expect(page.getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1)
  await expect(page).toHaveURL(/\/crm\/deals$/)
})

test('a quick swipe on a card scrolls instead of dragging it', async ({ page }) => {
  const moves = await openDeals(page)
  const box = (await card(page).boundingBox())!
  const touch = await touchscreen(page)
  const x = box.x + 200
  const y = box.y + 30
  // Not Input.synthesizeScrollGesture: it never moved the board on CI's Linux
  // Chromium. The first move goes out with the touch, so a slow machine can't
  // turn the swipe into a hold.
  await Promise.all([touch('touchStart', { x, y }), touch('touchMove', { x: x - 20, y })])
  for (let i = 2; i <= 10; i++) await touch('touchMove', { x: x - 20 * i, y })
  await touch('touchEnd')
  await expect(page.getByTestId('pipeline-chip-Proposal')).toHaveAttribute('aria-current', 'true')
  expect(moves).toEqual([])
})

test('a card dragged down its own lane is reordered', async ({ page }) => {
  const moves = await openDeals(page, { extra: 3 })
  await page.getByTestId('pipeline-mobile').evaluate(el => el.scrollIntoView())
  const from = (await card(page).boundingBox())!
  await holdAndDrag(page, [{ x: from.x + 40, y: from.y + 30 }, { x: from.x + 45, y: from.y + from.height * 1.8 }])
  // Between Deal 32 (position 2) and Deal 33 (position 3).
  await expect.poll(() => moves).toEqual([{ stage: 'Qualified', position: 2.5 }])
})

test('holding a card at the screen edge scrolls to further stages', async ({ page }) => {
  await openDeals(page)
  const from = (await card(page).boundingBox())!
  await holdAndDrag(page, [{ x: from.x + 40, y: from.y + 30 }, { x: 355, y: from.y + 60, rest: 2500 }, { x: 200, y: from.y + 60 }])
  await expect(page.getByTestId('pipeline-chip-Lost')).toHaveAttribute('aria-current', 'true')
  // Lost asks why first, so nothing has moved yet.
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(lane(page, 'Qualified').getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1)
})

test('a move shows at once, before the API answers', async ({ page }) => {
  const moves = await openDeals(page, { delay: 3000 })
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await page.getByTestId('pipeline-move-to-Proposal').click()
  await expect(lane(page, 'Proposal').getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1, { timeout: 1500 })
  await expect(page.getByTestId('pipeline-chip-Proposal')).toContainText('1', { timeout: 1000 })
  await expect(page.getByText('Deal moved to')).toHaveCount(0)
  await expect(page.getByText('Deal moved to').first()).toBeVisible()
  await expect(card(page)).toHaveCount(1)
  expect(moves).toHaveLength(1)
})

test('a failed move puts the card back', async ({ page }) => {
  await openDeals(page, { delay: 500, fail: true })
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await page.getByTestId('pipeline-move-to-Proposal').click()
  await expect(lane(page, 'Proposal').getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1)
  await expect(lane(page, 'Qualified').getByTestId('pipeline-mobile-card-deal-31')).toHaveCount(1)
  await expect(page.getByTestId('pipeline-chip-Qualified')).toContainText('1')
  await expect(page.getByTestId('pipeline-chip-Proposal')).toContainText('0')
})

test('going back from a deal returns to the same lane and card', async ({ page }) => {
  await openDeals(page, { extra: 11 })
  await page.getByTestId('pipeline-chip-Negotiation').click()
  await expect(page.getByTestId('pipeline-chip-Negotiation')).toHaveAttribute('aria-current', 'true')
  await card(page, 60).getByRole('button').first().click()
  await expect(page).toHaveURL(/\/crm\/deals\/60/)
  await page.goBack()
  await expect(page.getByTestId('pipeline-chip-Negotiation')).toHaveAttribute('aria-current', 'true')

  // The lane's own scroll comes back too.
  await page.getByTestId('pipeline-chip-Qualified').click()
  await expect(page.getByTestId('pipeline-chip-Qualified')).toHaveAttribute('aria-current', 'true')
  await card(page, 40).scrollIntoViewIfNeeded()
  await card(page, 40).getByRole('button').first().click()
  await expect(page).toHaveURL(/\/crm\/deals\/40/)
  await page.goBack()
  await expect.poll(() => lane(page, 'Qualified').locator('[data-drag-lane]').evaluate(el => el.scrollTop)).toBeGreaterThan(300)
})

test('a phone held sideways keeps the phone board, and only one layout is rendered', async ({ page }) => {
  await openDeals(page)
  await expect(page.getByTestId('pipeline-card-deal-31')).toHaveCount(0)
  await page.setViewportSize({ width: 844, height: 390 })
  await expect(card(page)).toHaveCount(1)
  // A touch tablet gets the desktop board, with its move menu in sight.
  await page.setViewportSize({ width: 820, height: 1180 })
  await expect(card(page)).toHaveCount(0)
  await expect(page.getByTestId('pipeline-move-deal-31')).toHaveCSS('opacity', '1')
})

test('the filters start collapsed on a board and open from the page', async ({ page }) => {
  await openDeals(page)
  await expect(page.getByTestId('filter-bar')).toBeHidden()
  await page.getByTestId('filter-toggle-phone').click()
  await expect(page.getByTestId('filter-bar')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('filter-bar')).toBeVisible()
})

test('a locked lane neither gives nor takes cards', async ({ page }) => {
  const base = { company_id: null, assigned_to: null, source: 'Website', tags: [], email: '', phone: '', created_at: '2026-12-01T00:00:00Z', business_unit_item: null, position: 1 }
  const moves: unknown[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/prospect-stages': route => json(route, [{ id: 1, name: 'New', sort_order: 1, is_active: true, color: '', description: '' }]),
    'GET /prospects': (route, url) => json(route, url.searchParams.get('status') === 'Converted'
      ? [{ ...base, id: 2, name: 'Converted One', status: 'Converted', converted_lead_id: 77, stage_entered_at: base.created_at }]
      : [{ ...base, id: 1, name: 'Open One', status: 'New', converted_lead_id: null }]),
    'PATCH /prospects/1/status': async (route) => { moves.push(route.request().postDataJSON()); await json(route, base) },
  })
  await page.goto('/crm/prospects')
  const open = page.getByTestId('pipeline-mobile-card-prospect-1')
  await expect(open).toBeVisible()
  await expect(page.getByTestId('pipeline-mobile-move-prospect-2')).toHaveCount(0)
  const from = (await open.boundingBox())!
  const to = (await lane(page, 'Converted').boundingBox())!
  await holdAndDrag(page, [{ x: from.x + 40, y: from.y + 30 }, { x: to.x + 8, y: from.y + 60 }])
  await page.waitForTimeout(500)
  expect(moves).toEqual([])
  await expect(lane(page, 'New').getByTestId('pipeline-mobile-card-prospect-1')).toHaveCount(1)
})

test('the controls are big enough for a finger', async ({ page }) => {
  await openDeals(page)
  const expectBig = async (dataCy: string) => {
    const box = (await page.getByTestId(dataCy).boundingBox())!
    expect(Math.min(box.width, box.height), dataCy).toBeGreaterThanOrEqual(44)
  }
  for (const dataCy of ['pipeline-chip-Qualified', 'pipeline-mobile-move-deal-31', 'pipeline-mobile-add-Qualified', 'filter-toggle-phone']) await expectBig(dataCy)
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await expect(page.getByTestId('pipeline-move-to-Proposal')).toBeVisible()
  await expectBig('pipeline-move-to-Proposal')
})

test('the Move to sheet closes with a swipe down, and with Cancel', async ({ page }) => {
  const moves = await openDeals(page)
  const sheet = page.getByRole('dialog')
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await expect(sheet).toBeVisible()
  await page.waitForTimeout(700) // the slide-in
  const box = (await sheet.boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 150, y: box.y + 25 }] })
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 150, y: box.y + 25 + i * 22 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(sheet).toBeHidden()

  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await page.getByTestId('pipeline-move-cancel').click()
  await expect(sheet).toBeHidden()
  expect(moves).toEqual([])
})

test('a Move to list too long for the screen scrolls, and a swipe never leaves the sheet stuck', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 240 })
  await openDeals(page)
  const touch = await touchscreen(page)
  await page.getByTestId('pipeline-mobile-move-deal-31').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(700) // the slide-in
  const last = page.getByTestId('pipeline-move-cancel')
  await expect(last).not.toBeInViewport()
  // Two swipes up: the list is longer than one reaches.
  for (let swipe = 0; swipe < 2; swipe++) {
    await touch('touchStart', { x: 400, y: 215 })
    for (let i = 1; i <= 10; i++) await touch('touchMove', { x: 400, y: 215 - 15 * i })
    await touch('touchEnd')
  }
  await expect(last).toBeInViewport()
  await expect(page.locator('.vaul-dragging')).toHaveCount(0)
})

test('a held card lifts before the finger moves, and letting go in place does not open it', async ({ page }) => {
  await openDeals(page)
  const touch = await touchscreen(page)
  const box = (await card(page).boundingBox())!
  const point = { x: box.x + 40, y: box.y + 30 }
  await touch('touchStart', point)
  await expect(card(page)).toHaveClass(/kanban-card-held/)
  await touch('touchEnd')
  await expect(card(page)).not.toHaveClass(/kanban-card-held/)
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/\/crm\/deals$/)

  // A plain tap still opens it.
  await touch('touchStart', point)
  await touch('touchEnd')
  await expect(page).toHaveURL(/\/crm\/deals\/31/)
})

test.describe('narrow window with a mouse', () => {
  test.use({ isMobile: false, hasTouch: false })

  test('a click opens a card', async ({ page }) => {
    await openDeals(page)
    await touchscreen(page) // once dragging is ready
    await card(page).getByText('Renewal Deal').click()
    await expect(page).toHaveURL(/\/crm\/deals\/31/)
  })
})

test.describe('touch tablet', () => {
  test.use({ viewport: { width: 820, height: 1180 } })

  test('the side-by-side board drags with a hold too, and its controls fit a finger', async ({ page }) => {
    const moves = await openDeals(page)
    const deal = page.getByTestId('pipeline-card-deal-31')
    // Not the browser's own drag, which a mouse gets.
    expect(await deal.evaluate(el => (el as HTMLElement).draggable)).toBe(false)
    expect((await page.getByTestId('pipeline-move-deal-31').boundingBox())!.width).toBeGreaterThanOrEqual(44)
    const from = (await deal.boundingBox())!
    const to = (await page.getByTestId('pipeline-column-Proposal').boundingBox())!
    await holdAndDrag(page, [{ x: from.x + 40, y: from.y + 30 }, { x: to.x + 100, y: from.y + 60 }])
    await expect.poll(() => moves.map(m => m.stage)).toEqual(['Proposal'])
    await expect(page.getByTestId('pipeline-column-Proposal').getByTestId('pipeline-card-deal-31')).toBeVisible()
    await expect(page).toHaveURL(/\/crm\/deals$/)
  })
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
