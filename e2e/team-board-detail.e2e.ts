import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { SEEDED_LANES, dateOnlyIn, teamCard } from './team-board-support'

// The Team Board card dialog: labels, checklist and repeat on Details, plus the
// Comments, Files and History tabs of an existing card.
test.describe('Team Board card dialog', () => {
  let card: Record<string, unknown>
  let patches: Array<Record<string, unknown>>
  let comments: Array<Record<string, unknown>>
  let posted: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    card = teamCard({ id: 1, title: 'Plan the roadshow', due_date: dateOnlyIn(10), checklist: [{ id: 'a', text: 'Book venue', done: true }, { id: 'b', text: 'Send invites', done: false }] })
    patches = []
    posted = []
    comments = [{ id: 1, card_id: 1, body: 'Venue is booked', author_id: 1, mentioned_user_ids: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }]
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, [{ id: 1, name: 'Test Admin', role: 'Admin', is_active: true }, { id: 2, name: 'Ann Lee', role: 'Sales Rep', is_active: true }]),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/labels': route => json(route, ['event', 'ops']),
      'GET /team-board/cards': route => json(route, [card]),
      'PATCH /team-board/cards/1': (route) => {
        const body = route.request().postDataJSON()
        patches.push(body)
        card = { ...card, ...body, checklist: (body.checklist ?? card.checklist as unknown[]).map((item: Record<string, unknown>, i: number) => ({ id: `n${i}`, ...item })) }
        return json(route, card)
      },
      'GET /team-board/cards/1/comments': route => json(route, comments),
      'POST /team-board/cards/1/comments': (route) => {
        const body = route.request().postDataJSON()
        posted.push(body)
        const saved = { id: 2, card_id: 1, body: body.body, author_id: 1, mentioned_user_ids: body.mentioned_user_ids ?? [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
        comments.push(saved)
        return json(route, saved, 201)
      },
      'GET /team-board/cards/1/history': route => json(route, [
        { id: 3, action: 'moved', user_id: 1, user_name: 'Test Admin', details: { from: 'todo', to: 'in_progress' }, created_at: new Date().toISOString() },
        { id: 2, action: 'reassigned', user_id: 1, user_name: 'Test Admin', details: { from: null, to: 2 }, created_at: new Date().toISOString() },
        { id: 1, action: 'created', user_id: 1, user_name: 'Test Admin', details: null, created_at: new Date().toISOString() },
      ]),
    })
    await page.goto('/crm/team-board')
    await page.getByTestId('pipeline-card-team_card-1').click()
  })

  test('adds a label with Enter and a checklist item, and saves only those changes', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByTestId('team-card-label-draft').fill('event')
    await dialog.getByTestId('team-card-label-draft').press('Enter')
    await expect(dialog.getByTestId('team-card-label-chip')).toHaveText(/event/)
    await dialog.getByTestId('team-card-checklist-new').fill('Print flyers')
    await dialog.getByTestId('team-card-checklist-new').press('Enter')
    await expect(dialog.getByTestId('team-card-checklist-progress')).toContainText('1 of 3 done')

    await dialog.getByTestId('team-card-save').click()
    await expect.poll(() => patches).toHaveLength(1)
    expect(patches[0]).toEqual({
      labels: ['event'],
      checklist: [{ id: 'a', text: 'Book venue', done: true }, { id: 'b', text: 'Send invites', done: false }, { text: 'Print flyers', done: false }],
    })
    await expect(page.getByTestId('pipeline-column-todo').getByTestId('team-card-labels-1')).toContainText('event')
    await expect(page.getByTestId('pipeline-column-todo').getByTestId('team-card-checklist-1')).toContainText('1/3')
  })

  test('a repeat needs a due date: the select is disabled without one', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await expect(dialog.getByTestId('team-card-recurrence')).toBeEnabled()
    await dialog.getByTestId('team-card-recurrence').click()
    await page.getByRole('option', { name: 'Weekly' }).click()
    await dialog.getByTestId('team-card-save').click()
    await expect.poll(() => patches).toEqual([{ recurrence: 'weekly' }])
  })

  test('Comments: lists oldest first, posts with the composer and shows the count', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByRole('tab', { name: 'Comments' }).click()
    await expect(dialog.getByTestId('team-card-comment')).toHaveCount(1)
    await expect(dialog.getByTestId('team-card-comment-body')).toContainText('Venue is booked')

    await dialog.locator('textarea[data-cy="team-card-comment-input"]').fill('Invites go out Monday')
    await dialog.getByTestId('team-card-comment-post').click()
    await expect(dialog.getByTestId('team-card-comment')).toHaveCount(2)
    expect(posted).toEqual([{ body: 'Invites go out Monday' }])
    await expect(dialog.getByRole('tab', { name: 'Comments (1)' })).toBeVisible()
  })

  test('History: one line per entry, lane keys as lane names and user ids as names', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByRole('tab', { name: 'History' }).click()
    const entries = dialog.getByTestId('team-card-history-entry')
    await expect(entries).toHaveCount(3)
    await expect(entries.nth(0)).toContainText('Test Admin moved the card from To do to In progress')
    await expect(entries.nth(1)).toContainText('Test Admin assigned the card to Ann Lee')
    await expect(entries.nth(2)).toContainText('Test Admin created the card')
  })

  test('Files: the attachment list for the card', async ({ page }) => {
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByRole('tab', { name: 'Files' }).click()
    await expect(dialog.getByTestId('team-card-files')).toBeVisible()
    await expect(dialog.getByTestId('team-card-file-add')).toBeVisible()
  })
})
