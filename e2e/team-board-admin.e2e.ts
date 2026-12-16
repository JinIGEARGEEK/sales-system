import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { SEEDED_LANES, teamCard, teamLane } from './team-board-support'

// Admin side of the Team Board: lanes in Pipeline Config, the bell's link to a
// card, and restoring a deleted card from Trash.
test('an Admin adds a lane in Pipeline Config and it becomes a board column', async ({ page }) => {
  let lanes = [...SEEDED_LANES]
  const posts: Record<string, unknown>[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-board/lanes': route => json(route, lanes),
    'GET /team-board/cards': route => json(route, [teamCard({ id: 1, title: 'Order name cards' })]),
    'POST /admin/team-board-lanes': async (route) => {
      const body = route.request().postDataJSON()
      posts.push(body)
      const created = teamLane(5, 'blocked', body.name, { color: body.color, is_done: body.is_done, sort_order: 5 })
      lanes = [...lanes, created]
      await json(route, created, 201)
    },
  })
  await page.goto('/admin/pipeline-config?tab=teamBoard')
  const panel = page.getByTestId('team-board-lanes-panel')
  await expect(panel).toContainText('In review')

  await page.getByTestId('team-lane-add').click()
  const dialog = page.getByRole('dialog', { name: 'Add Team Board Lane' })
  await dialog.locator('input[name="name"]').fill('Blocked')
  await dialog.getByRole('radio', { name: 'Colour #E2445C' }).click()
  await dialog.getByTestId('team-lane-save').click()
  await expect(page.getByText('Lane saved', { exact: true })).toBeVisible()
  expect(posts).toEqual([{ name: 'Blocked', description: '', color: '#E2445C', is_done: false }])

  await page.goto('/crm/team-board')
  await expect(page.getByTestId('pipeline-column-blocked')).toBeVisible()
})

test('deactivating a lane that holds cards explains why', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-board/lanes': route => json(route, SEEDED_LANES),
    'DELETE /admin/team-board-lanes/2': route => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: { code: 'LANE_NOT_EMPTY', message: 'lane not empty' } }) }),
  })
  await page.goto('/admin/pipeline-config?tab=teamBoard')
  await page.locator('[data-stage-name="In progress"]').getByTestId('stage-order-menu').click()
  await page.getByRole('menuitem', { name: 'Deactivate' }).click()
  await page.getByTestId('confirm-delete-confirm').click()
  await expect(page.getByText('This lane still has cards. Move them to another lane first.', { exact: true })).toBeVisible()
})

test('a Team Board bell notification opens the card dialog and drops the query param', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-board/lanes': route => json(route, SEEDED_LANES),
    'GET /team-board/cards': route => json(route, [teamCard({ id: 7, title: 'Book the venue' }), teamCard({ id: 8, title: 'Other card' })]),
    'GET /notifications/unread-count': route => json(route, { count: 1 }),
    'GET /notifications': route => json(route, [{
      id: 1, kind: 'team_card_assigned', task_id: null, activity_id: null, actor_id: 2, title: 'Book the venue', body: '',
      read_at: null, created_at: new Date().toISOString(), related_type: 'team_card', related_id: 7, related_name: '', actor_name: 'Ann Lee',
    }]),
    'PATCH /notifications/1/read': route => json(route, { id: 1, kind: 'team_card_assigned', read_at: new Date().toISOString(), created_at: new Date().toISOString(), related_type: 'team_card', related_id: 7 }),
  })
  await page.goto('/crm/team-board')
  await page.getByTestId('notification-bell').click()
  const item = page.getByTestId('notification-item')
  await expect(item).toContainText('Ann Lee assigned you the card "Book the venue"')
  await item.click()

  const dialog = page.getByRole('dialog', { name: 'Edit card' })
  await expect(dialog.locator('input[data-cy="team-card-title"]')).toHaveValue('Book the venue')
  await expect(page).not.toHaveURL(/card=/)
})

test('a deep link ?card= opens that card on load', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-board/lanes': route => json(route, SEEDED_LANES),
    'GET /team-board/cards': route => json(route, [teamCard({ id: 7, title: 'Book the venue' })]),
  })
  await page.goto('/crm/team-board?card=7')
  await expect(page.getByRole('dialog', { name: 'Edit card' }).locator('input[data-cy="team-card-title"]')).toHaveValue('Book the venue')
  await expect(page).not.toHaveURL(/card=/)
})

test('Trash lists deleted Team Board cards and restores one', async ({ page }) => {
  let trash = [{ ...teamCard({ id: 4, title: 'Deleted banner', status: 'review' }), deleted_at: new Date().toISOString() }]
  const restored: string[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /team-board/lanes': route => json(route, SEEDED_LANES),
    'GET /team-board/cards/trash': route => json(route, trash),
    'POST /team-board/cards/4/restore': async (route) => {
      restored.push('4')
      const card = trash[0]
      trash = []
      await json(route, card)
    },
  })
  await page.goto('/admin/trash?tab=teamCards')
  await expect(page.getByRole('table').getByText('Deleted banner')).toBeVisible()
  await expect(page.getByRole('table').getByText('In review')).toBeVisible()
  await page.getByRole('table').getByRole('button', { name: 'Actions' }).first().click()
  await page.getByRole('menuitem', { name: 'Restore' }).click()
  await page.getByTestId('confirm-delete-confirm').click()
  await expect(page.getByText('Team Board cards restored', { exact: true })).toBeVisible()
  expect(restored).toEqual(['4'])
})
