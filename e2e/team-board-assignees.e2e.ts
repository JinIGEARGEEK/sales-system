import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { SEEDED_LANES, teamCard } from './team-board-support'

// Several equal assignees on a Team Board card: add two, save sends
// assignee_ids only, the card face shows both, removing one patches the
// shorter list, and History words added/removed (and the older from/to).
test.describe('Team Board assignees', () => {
  let card: Record<string, unknown>
  let patches: Array<Record<string, unknown>>
  let cardParams: string[]

  test.beforeEach(async ({ page }) => {
    card = teamCard({ id: 1, title: 'Plan the roadshow' })
    patches = []
    cardParams = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, [
        { id: 1, name: 'Test Admin', role: 'Admin', is_active: true },
        { id: 2, name: 'Ann Lee', role: 'Sales Rep', is_active: true },
        { id: 3, name: 'Bob Tan', role: 'Sales Rep', is_active: true },
      ]),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/labels': route => json(route, []),
      'GET /team-board/cards': (route) => {
        cardParams.push(new URL(route.request().url()).search)
        return json(route, [card])
      },
      'PATCH /team-board/cards/1': (route) => {
        const body = route.request().postDataJSON()
        patches.push(body)
        card = { ...card, ...body }
        return json(route, card)
      },
      'GET /team-board/cards/1/history': route => json(route, [
        { id: 4, action: 'reassigned', user_id: 1, user_name: 'Test Admin', details: { added: [], removed: [3] }, created_at: new Date().toISOString() },
        { id: 3, action: 'reassigned', user_id: 1, user_name: 'Test Admin', details: { added: [2, 3], removed: [] }, created_at: new Date().toISOString() },
        { id: 2, action: 'reassigned', user_id: 1, user_name: 'Test Admin', details: { from: 2, to: 3 }, created_at: new Date().toISOString() },
      ]),
    })
    await page.goto('/crm/team-board')
  })

  test('hovering an assignee shows the full name at once', async ({ page }) => {
    card = { ...card, assignee_ids: [2, 3] }
    await page.reload()
    await page.getByTestId('team-card-assignee-1').first().hover()
    // No native-title delay: the tooltip is on screen well under a second.
    await expect(page.locator('[data-reka-popper-content-wrapper]').getByText('Ann Lee').first()).toBeVisible({ timeout: 500 })
  })

  test('add two assignees, then remove one', async ({ page }) => {
    const face = page.getByTestId('pipeline-column-todo')
    await expect(face.getByText('Unassigned')).toBeVisible()

    await page.getByTestId('pipeline-card-team_card-1').click()
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByTestId('team-card-assignees').click()
    await page.getByRole('option', { name: 'Ann Lee' }).click()
    await page.getByRole('option', { name: 'Bob Tan' }).click()
    await page.keyboard.press('Escape')
    await expect(dialog.getByTestId('team-card-assignees-chip')).toHaveCount(2)

    await dialog.getByTestId('team-card-save').click()
    await expect.poll(() => patches).toEqual([{ assignee_ids: [2, 3] }])
    await expect(face.getByTestId('team-card-assignee-1')).toHaveCount(2)
    await expect(face.getByTestId('team-card-assignees-1')).toHaveAttribute('aria-label', 'Assigned to Ann Lee, Bob Tan')

    await page.getByTestId('pipeline-card-team_card-1').click()
    const reopened = page.getByRole('dialog', { name: 'Edit card' })
    await reopened.getByTestId('team-card-assignees-remove').first().click()
    await expect(reopened.getByTestId('team-card-assignees-chip')).toHaveCount(1)
    await reopened.getByTestId('team-card-save').click()
    await expect.poll(() => patches).toEqual([{ assignee_ids: [2, 3] }, { assignee_ids: [3] }])
    await expect(face.getByTestId('team-card-assignee-1')).toHaveCount(1)
  })

  test('History words added, removed and the older from/to shape', async ({ page }) => {
    await page.getByTestId('pipeline-card-team_card-1').click()
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByRole('tab', { name: 'History' }).click()
    const entries = dialog.getByTestId('team-card-history-entry')
    await expect(entries.nth(0)).toContainText('Test Admin removed Bob Tan from the card')
    await expect(entries.nth(1)).toContainText('Test Admin added Ann Lee, Bob Tan to the card')
    await expect(entries.nth(2)).toContainText('Test Admin reassigned the card from Ann Lee to Bob Tan')
  })

  test('My cards sends mine=true', async ({ page }) => {
    await page.goto('/crm/team-board?assigned_to=mine')
    await expect.poll(() => cardParams.some(search => search.includes('mine=true') && !search.includes('assigned_to'))).toBe(true)
  })
})
