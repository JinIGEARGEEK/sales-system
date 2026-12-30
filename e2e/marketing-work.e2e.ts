import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn, todayDateOnly } from './support'
import type { ApiHandler } from './support'

// The repeated work of Marketing mode done in one go: posting what is due,
// scheduling every ready piece, a whole round of results or counts in one
// sheet, and several ideas at once.
type Row = Record<string, unknown>

const dayFromToday = (days: number) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const SETTINGS = {
  video_maker_id: null, graphics_maker_id: null, website_url: 'https://example.com',
  stage_days: { idea: 2, script: 2, reel: 3, video: 5, carousel: 2, photo: 1, ready: 1 },
  channels: [
    { channel: 'instagram', enabled: true, days_ahead: 1, time: '07:30', caption_ending: '' },
    { channel: 'tiktok', enabled: true, days_ahead: 1, time: '19:00', caption_ending: 'More: {link}' },
  ],
}
const card = (id: number, changes: Row = {}): Row => ({
  id, title: `Piece ${id}`, format: 'reel', source: 'manual', stage: 'idea', idea_status: 'new', hot_reason: '', note: '', drop_reason: '', repeat: 'none',
  hook_options: [], selected_hook: 0, script: '', file_url: '', file_public: false, length: '', captions: {}, due_date: null,
  stage_entered_at: '2026-12-01T03:00:00Z', approved_at: null, assignee_ids: [], posts: [], created_by: 1,
  created_at: '2026-12-01T03:00:00Z', updated_at: '2026-12-01T03:00:00Z', ...changes,
})
const post = (id: number, card_id: number, changes: Row = {}): Row => ({
  id, card_id, channel: 'instagram', post_date: todayDateOnly(), post_time: '00:00', status: 'scheduled', failure_reason: '',
  post_url: '', posted_at: null, results: null, results_due: false, ...changes,
})
const WORK = { new_ideas: 0, scripts_to_approve: 0, in_production: 0, ready_to_schedule: 0, scheduled: 0, overdue: 0, failed_posts: 0, posts_due: 0, results_due: 0 }
const insights = (work: Row = {}): Row => ({
  period: { from: '2026-12-23', to: '2026-12-29', prev_from: '2026-12-16', prev_to: '2026-12-22' }, channel: 'instagram', channels: [], daily: [],
  weekdays: [], best_weekday: null, posts: [], formats: [], action: { code: 'add_numbers' }, work: { ...WORK, ...work },
})

// A board that keeps what is written to it; `writes` is what was sent.
const openBoard = async (page: Page, cards: Row[], extra: Record<string, ApiHandler> = {}) => {
  const board = { cards, writes: [] as { to: string, body: Row }[] }
  const write = (path: string, answer: (body: Row) => unknown): ApiHandler => async (route) => {
    const body = route.request().postDataJSON() as Row
    board.writes.push({ to: path, body })
    await json(route, answer(body))
  }
  const replace = (next: Row) => {
    board.cards = board.cards.map(row => (row.id === next.id ? next : row))
    return next
  }
  const handlers: Record<string, ApiHandler> = {}
  for (const row of cards) {
    const current = () => board.cards.find(item => item.id === row.id)!
    handlers[`PATCH /marketing/contents/${row.id}`] = write(`card ${row.id}`, body => replace({ ...current(), ...body }))
    handlers[`PUT /marketing/contents/${row.id}/schedule`] = write(`schedule ${row.id}`, body => replace({
      ...current(), stage: 'scheduled', captions: body.captions, posts: (body.posts as Row[]).map((slot, index) => post(row.id as number * 10 + index, row.id as number, slot)),
    }))
    for (const item of row.posts as Row[]) {
      const change = (changes: Row) => {
        const posts = (current().posts as Row[]).map(entry => (entry.id === item.id ? { ...entry, ...changes } : entry))
        return replace({ ...current(), posts, stage: posts.some(entry => entry.status === 'scheduled') ? 'scheduled' : 'posted' })
      }
      handlers[`PATCH /marketing/posts/${item.id}`] = write(`post ${item.id}`, change)
      handlers[`PUT /marketing/posts/${item.id}/results`] = write(`results ${item.id}`, ({ post_url, ...results }) => change({ results, results_due: false, ...(post_url ? { post_url } : {}) }))
    }
  }
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, { ...ADMIN, role: 'Marketing' }),
    'GET /marketing/settings': route => json(route, SETTINGS),
    'GET /marketing/contents': (route, url) => {
      const stages = url.searchParams.get('stage')?.split(',')
      return json(route, board.cards.filter(row => !stages || stages.includes(row.stage as string)))
    },
    'GET /marketing/insights': route => json(route, insights()),
    ...handlers,
    ...extra,
  })
  return board
}

test('what is due is posted from one page: caption, link, done', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await context.route(/tiktok\.com/, route => route.fulfill({ contentType: 'text/html', body: '<title>TikTok</title>' }))
  const board = await openBoard(page, [
    card(5, { stage: 'scheduled', captions: { tiktok: 'Our caption' }, posts: [post(51, 5), post(52, 5, { channel: 'tiktok' }), post(53, 5, { channel: 'facebook', post_date: dayFromToday(3) })] }),
    card(6, { stage: 'scheduled', posts: [post(61, 6, { post_date: dayFromToday(2), post_time: '19:00' })] }),
  ], { 'GET /marketing/insights': route => json(route, insights({ posts_due: 2, failed_posts: 1 })) })
  await page.goto('/marketing/calendar')
  await page.getByTestId('marketing-section-tabs').getByRole('tab', { name: 'To post (3)' }).click()
  await expect(page).toHaveURL(/\/marketing\/to-post$/)
  await expect(page.getByTestId('to-post-6')).toHaveCount(0)
  await expect(page.getByTestId('to-post-upcoming').getByRole('listitem')).toHaveCount(2)

  const popup = page.waitForEvent('popup')
  await page.getByTestId('to-post-5-tiktok').getByTestId('to-post-copy-tiktok').click()
  expect((await popup).url()).toContain('tiktok.com')
  await page.bringToFront()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Our caption')

  const tiktok = page.getByTestId('to-post-5-tiktok')
  await tiktok.locator('input[data-cy="to-post-url-tiktok"]').fill('https://www.tiktok.com/@igg/video/1')
  await tiktok.getByTestId('to-post-mark-tiktok').click()
  await expect(tiktok).toHaveCount(0)
  await page.getByTestId('to-post-5-instagram').getByTestId('to-post-mark-instagram').click()
  await expect(page.getByText('Nothing to post right now')).toBeVisible()
  expect(board.writes).toEqual([
    { to: 'post 52', body: { status: 'posted', post_url: 'https://www.tiktok.com/@igg/video/1' } },
    { to: 'post 51', body: { status: 'posted', post_url: '' } },
  ])
})

test('every ready piece is scheduled at once, around a taken day', async ({ page }) => {
  const board = await openBoard(page, [
    card(1, { stage: 'ready', hook_options: ['First line'], posts: [] }),
    card(2, { stage: 'ready', captions: { tiktok: 'Written already' } }),
    card(3, { stage: 'ready' }),
    card(4, { stage: 'scheduled', posts: [post(41, 4, { post_date: dayFromToday(2), post_time: '07:30' })] }),
  ])
  await page.goto('/marketing/scheduler')
  await page.getByTestId('schedule-all').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('schedule-all-3').getByRole('checkbox').click()
  await expect(dialog.getByTestId('schedule-all-3')).toContainText('Not this time')
  await dialog.getByTestId('schedule-all-save').click()
  await expect(page.getByText('2 pieces scheduled', { exact: true })).toBeVisible()
  await expect(dialog).toHaveCount(0)
  const slot = (channel: string, days: number, post_time: string) => ({ channel, post_date: dayFromToday(days), post_time })
  const [first, second] = board.writes.map(row => row.body)
  expect(board.writes.map(row => row.to)).toEqual([expect.stringContaining('schedule'), expect.stringContaining('schedule')])
  // Day 2 has an Instagram post already, so that channel moves on to day 3.
  expect(first!.posts).toEqual([slot('instagram', 1, '07:30'), slot('tiktok', 1, '19:00')])
  expect(second!.posts).toEqual([slot('instagram', 3, '07:30'), slot('tiktok', 2, '19:00')])
  const byCard = Object.fromEntries(board.writes.map(row => [row.to, row.body.captions as Row]))
  expect(byCard['schedule 1']).toEqual({ instagram: 'First line', tiktok: 'First line\n\nMore: https://example.com/?utm_source=tiktok&utm_medium=social&utm_campaign=post-1' })
  expect(byCard['schedule 2']!.tiktok).toBe('Written already')
})

test('a round of results is pasted into one sheet and saved once', async ({ page }) => {
  const old = { status: 'posted', post_date: '2026-12-10', results_due: true }
  const board = await openBoard(page, [
    card(5, { stage: 'posted', posts: [post(51, 5, { ...old, post_url: 'https://www.instagram.com/p/abc/' })] }),
    card(6, { stage: 'posted', posts: [post(61, 6, { ...old, post_date: '2026-12-11' })] }),
  ], { 'GET /marketing/insights': route => json(route, insights({ results_due: 2 })) })
  await page.goto('/marketing/analytics')
  const sheet = page.getByTestId('results-due')
  const save = page.getByTestId('results-due-save')
  await expect(save).toBeDisabled()

  // Numbers without the views are pointed at, not sent.
  await sheet.locator('input[data-cy="count-61-likes"]').fill('4')
  await save.click()
  await expect(sheet.getByText('Add the views')).toBeVisible()
  expect(board.writes).toEqual([])

  await sheet.locator('input[data-cy="count-51-views"]').evaluate((el) => {
    const data = new DataTransfer()
    data.setData('text', '12,400\t9000\t310\n800\t700\t45')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  })
  await expect(sheet.locator('input[data-cy="count-61-likes"]')).toHaveValue('45')
  await sheet.locator('input[data-cy="results-due-url-61"]').fill('https://www.instagram.com/p/def/')
  await save.click()
  await expect(page.getByText('Results of 2 posts saved', { exact: true })).toBeVisible()
  const rest = { comments: 0, saves: 0, shares: 0 }
  expect(board.writes).toEqual([
    { to: 'results 51', body: { views: 12400, reach: 9000, likes: 310, ...rest } },
    { to: 'results 61', body: { views: 800, reach: 700, likes: 45, ...rest, post_url: 'https://www.instagram.com/p/def/' } },
  ])
})

test('several ideas are approved or dropped together, with a reason for Sales', async ({ page }) => {
  const board = await openBoard(page, [card(1), card(2), card(3, { requested_by: 3 }), card(4)])
  await page.goto('/marketing/ideas')
  await page.getByTestId('idea-pick-1').click()
  await page.getByTestId('idea-pick-2').click()
  await expect(page.getByTestId('ideas-bulk-bar')).toContainText('2 ideas selected')
  await page.getByTestId('ideas-bulk-approve').click()
  await expect(page.getByText('2 ideas approved, script templates added', { exact: true })).toBeVisible()
  expect(board.writes.map(row => [row.to, row.body.stage])).toEqual([['card 1', 'script'], ['card 2', 'script']])

  board.writes.length = 0
  await page.getByTestId('ideas-pick-all').click()
  await page.getByTestId('ideas-bulk-drop').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('drop-confirm').click()
  expect(board.writes).toEqual([])
  await dialog.getByTestId('drop-reason-later').click()
  await dialog.getByTestId('drop-confirm').click()
  await expect(page.getByText('2 ideas dropped', { exact: true })).toBeVisible()
  await expect(dialog).toHaveCount(0)
  expect(board.writes.map(row => row.body.stage)).toEqual(['dropped', 'dropped'])
  expect(board.writes.find(row => row.to === 'card 3')!.body.drop_reason).toBe('Good idea, but no time for it now')
})

test('dropping that stops halfway goes on with the rest', async ({ page }) => {
  const sent: number[] = []
  const answer = (id: number, ok: () => boolean): ApiHandler => async (route) => {
    sent.push(id)
    if (ok()) await json(route, card(id, { ...route.request().postDataJSON() as Row, requested_by: 3 }))
    else await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'SERVICE_UNAVAILABLE', message: 'Try again' } }) })
  }
  let up = false
  const ideas = [card(1, { requested_by: 3, created_at: '2026-12-03T03:00:00Z' }), card(2, { requested_by: 3 })]
  await openBoard(page, ideas, {
    'PATCH /marketing/contents/1': answer(1, () => sent[0] === 1 || up),
    'PATCH /marketing/contents/2': answer(2, () => sent[0] === 2 || up),
  })
  await page.goto('/marketing/ideas')
  await page.getByTestId('ideas-pick-all').click()
  await page.getByTestId('ideas-bulk-drop').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('drop-reason-covered').click()
  await dialog.getByTestId('drop-confirm').click()
  await expect(page.getByText('Card dropped', { exact: true })).toBeVisible()
  await expect(dialog).toContainText('Drop this idea?')
  up = true
  await dialog.getByTestId('drop-confirm').click()
  await expect(dialog).toHaveCount(0)
  expect(sent).toHaveLength(3)
  expect(sent[2]).toBe(sent[1])
})

test('every channel\'s day goes in one form', async ({ page }) => {
  const saved: Row[] = []
  await openBoard(page, [], {
    'GET /marketing/social-stats': (route, url) => json(route, url.searchParams.get('channel') === 'tiktok'
      ? [{ id: 9, channel: 'tiktok', day: dayFromToday(-1), views: 500, reach: null, engagements: null, shares: null, new_followers: null, followers: 80 }]
      : []),
    'PUT /marketing/social-stats': async (route) => {
      const body = route.request().postDataJSON() as Row
      saved.push(body)
      await json(route, { id: 10, ...body })
    },
  })
  await page.goto('/marketing/analytics')
  await page.getByTestId('marketing-add-stat').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.locator('input[data-cy="count-tiktok-views"]')).toHaveValue('500')
  await expect(dialog.getByTestId('social-stat-save')).toBeDisabled()
  await dialog.locator('input[data-cy="count-instagram-views"]').fill('1200')
  await dialog.locator('input[data-cy="count-tiktok-followers"]').fill('85')
  await dialog.getByTestId('social-stat-save').click()
  await expect(dialog).toHaveCount(0)
  const day = dayFromToday(-1)
  expect(saved).toHaveLength(2)
  expect(saved).toEqual(expect.arrayContaining([{ channel: 'instagram', day, views: 1200 }, { channel: 'tiktok', day, views: 500, followers: 85 }]))
})

test('every competitor\'s followers go in one form', async ({ page }) => {
  const competitor = (id: number, name: string) => ({
    id, name, channel: 'tiktok', handle: '', url: 'https://www.tiktok.com/@a', followers: 100, checked_on: '2026-12-01', note: '', best_hook: '', best_hook_views: 0, followers_change: null, change_since: null,
  })
  const saved: Row[] = []
  await openBoard(page, [], {
    'GET /marketing/competitors': route => json(route, [competitor(1, 'Studio A'), competitor(2, 'Studio B')]),
    'PATCH /marketing/competitors/2': async (route) => {
      const body = route.request().postDataJSON() as Row
      saved.push(body)
      await json(route, { ...competitor(2, 'Studio B'), ...body })
    },
  })
  await page.goto('/marketing/competitors')
  await page.getByTestId('competitor-counts').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('input[data-cy="count-2-followers"]').fill('1500')
  await dialog.getByTestId('competitor-counts-save').click()
  await expect(dialog).toHaveCount(0)
  expect(saved).toEqual([{ followers: 1500, checked_on: todayDateOnly() }])
})

test('a card repeats when set to, and makes another like itself', async ({ page }) => {
  const created: Row[] = []
  const board = await openBoard(page, [card(5, { stage: 'script', hook_options: ['First line'], script: 'Text', assignee_ids: [1] })], {
    'POST /marketing/contents': async (route) => {
      const body = route.request().postDataJSON() as Row
      created.push(body)
      await json(route, card(9, body), 201)
    },
  })
  await page.goto('/marketing/content')
  await page.getByTestId('content-open-5').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('tab', { name: 'Details' }).click()
  await dialog.getByTestId('content-repeat').click()
  await page.getByRole('option', { name: 'Every week' }).click()
  await dialog.getByTestId('content-card-save').click()
  await expect(dialog).toHaveCount(0)
  expect(board.writes).toEqual([{ to: 'card 5', body: { repeat: 'weekly' } }])

  await page.getByTestId('content-open-5').click()
  await dialog.getByTestId('content-card-more').click()
  await page.getByRole('menuitem', { name: 'Make another like this' }).click()
  await expect(dialog.locator('input[name="title"]')).toHaveValue('Piece 5')
  await dialog.locator('input[name="title"]').fill('Piece 5, part two')
  await dialog.getByTestId('content-card-save').click()
  await expect.poll(() => created).toHaveLength(1)
  expect(created[0]).toMatchObject({ title: 'Piece 5, part two', stage: 'script', script: 'Text', hook_options: ['First line'] })
})
