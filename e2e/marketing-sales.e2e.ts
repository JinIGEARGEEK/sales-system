import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import type { ApiHandler } from './support'

// Where Sales meets Marketing: sending an idea from a record, posts to pass
// on to a customer, and the two bell alerts that go with them.
const LEAD = {
  id: 7, name: 'Pim', status: 'Contacted', source: 'Website', company_id: null, assigned_to: 1, tags: [], position: 1,
  email: '', phone: '', line_id: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
  classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
  location: '', budget_identified: false, created_at: '2026-12-01T03:00:00Z',
}
const POSTS = [
  { key: 'card-12', card_id: 12, title: 'How long does a website take?', text: 'Three things decide it.', format: 'reel', posted_on: '2026-12-20', links: [{ channel: 'instagram', url: 'https://www.instagram.com/p/abc/' }, { channel: 'tiktok', url: 'https://www.tiktok.com/@igg/video/1' }] },
  { key: 'post-3', card_id: null, title: 'Behind the scenes', text: '', format: 'photo', posted_on: '2026-12-02', links: [{ channel: 'facebook', url: 'https://www.facebook.com/p/9' }] },
]

const openAsRep = async (page: Page, handlers: Record<string, ApiHandler> = {}) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, { ...ADMIN, role: 'Sales Rep' }),
    'GET /leads/7': route => json(route, LEAD),
    'GET /marketing/shared-content': (route, url) => json(route, url.searchParams.has('card_id') ? POSTS.slice(0, 1) : POSTS),
    ...handlers,
  })
}

test('a rep sends an idea from a Lead, linked to it unless unticked', async ({ page }) => {
  const sent: Record<string, unknown>[] = []
  await openAsRep(page, {
    'POST /marketing/idea-requests': async (route) => {
      sent.push(route.request().postDataJSON() as Record<string, unknown>)
      await json(route, { id: 40, title: 'x', stage: 'idea', created_at: '2026-12-30T03:00:00Z', links: [] }, 201)
    },
  })
  await page.goto('/crm/leads/7')
  await page.getByTestId('lead-send-idea').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByTestId('send-idea-save').click()
  expect(sent).toEqual([])
  await dialog.locator('input[data-cy="send-idea-title"]').fill('How long does a website take?')
  await dialog.getByTestId('send-idea-save').click()
  await expect(page.getByText('Idea sent to Marketing', { exact: true })).toBeVisible()
  await expect(dialog).toHaveCount(0)

  // From the "+" on the same page, without the link.
  await page.getByTestId('quick-add').click()
  await page.getByRole('menuitem', { name: /Send idea to Marketing/ }).click()
  await dialog.locator('input[data-cy="send-idea-title"]').fill('Do you do logos?')
  await dialog.getByRole('checkbox').click()
  await dialog.getByTestId('send-idea-save').click()
  await expect.poll(() => sent).toEqual([
    { title: 'How long does a website take?', related_type: 'lead', related_id: 7 },
    { title: 'Do you do logos?' },
  ])
})

test('a rep copies a post\'s link, and follows an idea they sent', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await openAsRep(page, {
    'GET /marketing/idea-requests': route => json(route, [
      { id: 12, title: 'How long does a website take?', stage: 'posted', created_at: '2026-12-01T03:00:00Z', links: POSTS[0]!.links },
      { id: 13, title: 'Do you do logos?', stage: 'idea', created_at: '2026-12-29T03:00:00Z', links: [] },
      { id: 14, title: 'Our office cat', stage: 'dropped', drop_reason: 'We already have a post about this', created_at: '2026-12-28T03:00:00Z', links: [] },
    ]),
  })
  await page.goto('/')
  await page.locator('aside nav').getByRole('link', { name: 'Content to share' }).click()
  await page.getByTestId('shared-card-12').getByRole('button', { name: 'Copy TikTok link' }).click()
  await expect(page.getByText('Link copied', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://www.tiktok.com/@igg/video/1')
  // One address: no need to name the channel.
  await expect(page.getByTestId('shared-post-3').getByRole('button', { name: 'Copy link' })).toBeVisible()

  await page.getByRole('tab', { name: 'Ideas I sent' }).click()
  await expect(page.getByTestId('shared-idea-12')).toContainText('Live')
  await expect(page.getByTestId('shared-idea-13')).toContainText('Waiting for Marketing')
  await expect(page.getByTestId('shared-idea-14')).toContainText('Reason: We already have a post about this')
})

test('the bell opens the rep\'s live idea, and a Lead handed over', async ({ page }) => {
  const row = { task_id: null, activity_id: null, actor_id: 2, body: '', read_at: null, created_at: '2026-12-30T03:00:00Z', actor_name: 'Mai' }
  const live = { ...row, id: 1, kind: 'content_request_posted', title: 'How long does a website take?', related_type: 'content_card', related_id: 12, related_name: 'How long does a website take?' }
  await openAsRep(page, {
    'GET /notifications': route => json(route, [
      live,
      { ...row, id: 2, kind: 'lead_assigned', title: 'Pim', related_type: 'lead', related_id: 7, related_name: 'Pim' },
      { ...row, id: 3, kind: 'content_request_dropped', title: 'Our office cat', body: 'Already covered', related_type: 'content_card', related_id: 14, related_name: 'Our office cat' },
    ]),
    'PATCH /notifications/1/read': route => json(route, { ...live, read_at: '2026-12-30T04:00:00Z' }),
  })
  await page.goto('/')
  await page.getByTestId('notification-bell').click()
  const items = page.getByTestId('notification-item')
  await expect(items.nth(1)).toContainText('Mai gave you a Lead')
  await expect(items.nth(1)).toHaveAttribute('href', '/crm/leads/7')
  await expect(items.nth(2)).toContainText('Already covered')
  await expect(items.nth(2)).toHaveAttribute('href', '/crm/shared-content?tab=ideas')
  await items.nth(0).click()
  await expect(page.getByTestId('shared-one-post')).toBeVisible()
  await expect(page.getByTestId('shared-content-list').getByRole('listitem')).toHaveCount(1)
  await page.getByTestId('shared-show-all').click()
  await expect(page.getByTestId('shared-content-list').getByRole('listitem')).toHaveCount(2)
})

test('a Lead can be linked to the post it came from', async ({ page }) => {
  const saves: Record<string, unknown>[] = []
  await openAsRep(page, {
    'GET /marketing/post-options': route => json(route, [{ id: 12, title: 'How long does a website take?' }]),
    'PUT /leads/7': async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>
      saves.push(body)
      await json(route, { ...LEAD, ...body })
    },
  })
  await page.goto('/crm/leads/7')
  const picker = page.locator('[data-cy="ad-attribution-post"][role="combobox"], button[data-cy="ad-attribution-post"]').first()
  if (!await picker.isVisible()) await page.getByRole('button', { name: /more details/i }).click()
  await expect(picker).toContainText('Not from a post')
  await picker.click()
  await page.getByRole('option', { name: 'How long does a website take?' }).click()
  await page.getByRole('button', { name: 'Save', exact: false }).last().click()
  await expect.poll(() => saves.length).toBe(1)
  expect(saves[0]).toMatchObject({ content_card_id: 12, ad_campaign_id: null })
})
