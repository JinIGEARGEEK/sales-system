import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Team Board (Overview section, under Overview Pipeline): standalone team
// cards in four fixed lanes. Cards open an edit dialog, "Add card" creates one
// in the chosen lane, the card's Move to... menu sends PATCH .../move, and
// Operation (no Leads/Deals) still gets the entry.
const card = (overrides: Record<string, unknown>) => ({
  id: 1, title: 'Order name cards', description: '', status: 'todo', priority: 'medium', assigned_to: null,
  due_date: null, position: 1, created_by: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), completed_at: null,
  ...overrides,
})

test.describe('Team Board', () => {
  let cards: Array<Record<string, unknown>>
  let created: Array<Record<string, unknown>>
  let moved: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    cards = [
      card({ id: 1, title: 'Order name cards' }),
      card({ id: 2, title: 'Fix the booth banner', status: 'in_progress', priority: 'high', due_date: '2020-01-01', position: 1 }),
    ]
    created = []
    moved = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-board/cards': route => json(route, cards),
      'POST /team-board/cards': (route) => {
        const body = route.request().postDataJSON()
        created.push(body)
        const saved = card({ id: 3, ...body, position: 2 })
        cards.push(saved)
        return json(route, saved, 201)
      },
      'PATCH /team-board/cards/1/move': (route) => {
        const body = route.request().postDataJSON()
        moved.push(body)
        cards[0] = { ...cards[0], status: body.status, position: 1 }
        return json(route, cards[0])
      },
    })
  })

  test('sits under Overview Pipeline and shows each card in its lane', async ({ page }) => {
    await page.goto('/crm/team-board')
    const links = page.locator('aside nav a')
    await expect(links.filter({ hasText: 'Team Board' })).toBeVisible()
    const names = await links.allTextContents()
    const trimmed = names.map(name => name.trim())
    expect(trimmed.indexOf('Team Board')).toBe(trimmed.indexOf('Overview Pipeline') + 1)

    await expect(page.getByTestId('pipeline-column-todo').getByText('Order name cards')).toBeVisible()
    const inProgress = page.getByTestId('pipeline-column-in_progress')
    await expect(inProgress.getByText('Fix the booth banner')).toBeVisible()
    // High priority and a past due date are flagged on the card.
    await expect(inProgress.getByText('High')).toBeVisible()
    await expect(inProgress.getByText(/Overdue/)).toBeVisible()
  })

  test('Add card in a lane creates the card there', async ({ page }) => {
    await page.goto('/crm/team-board')
    await page.getByTestId('pipeline-add-review').click()
    const dialog = page.getByRole('dialog', { name: 'Add card' })
    await dialog.locator('input[data-cy="team-card-title"]').fill('Prepare audit pack')
    await dialog.getByTestId('team-card-save').click()

    await expect(page.getByTestId('pipeline-column-review').getByText('Prepare audit pack')).toBeVisible()
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ title: 'Prepare audit pack', status: 'review', priority: 'medium', assigned_to: null, due_date: null })
  })

  test('the Move to menu sends the move and the card changes lane', async ({ page }) => {
    await page.goto('/crm/team-board')
    const todo = page.getByTestId('pipeline-column-todo')
    await todo.getByText('Order name cards').hover()
    await page.getByTestId('pipeline-move-team_card-1').click()
    await page.getByRole('menuitem', { name: 'Move to Done' }).click()

    await expect(page.getByTestId('pipeline-column-done').getByText('Order name cards')).toBeVisible()
    expect(moved).toEqual([{ status: 'done' }])
  })

  test('Operation gets the Team Board entry', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, { ...ADMIN, role: 'Operation' }),
      'GET /team-board/cards': route => json(route, cards),
    })
    await page.goto('/crm/team-board')
    await expect(page.locator('aside nav').getByRole('link', { name: 'Team Board' })).toBeVisible()
    await expect(page.getByTestId('pipeline-column-todo').getByText('Order name cards')).toBeVisible()
  })
})
