import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { SEEDED_LANES, dateOnlyIn, teamCard } from './team-board-support'

// Team Board (Overview section, under Overview Pipeline): standalone team
// cards in Admin-configurable lanes (the seeded four here). Cards open a
// detail dialog, "Add card" creates one in the chosen lane, the card's Move to...
// menu sends PATCH .../move, and Operation (no Leads/Deals) still gets the entry.
const card = teamCard

test.describe('Team Board', () => {
  let cards: Array<Record<string, unknown>>
  let created: Array<Record<string, unknown>>
  let moved: Array<Record<string, unknown>>
  let cardRequests: URL[]

  test.beforeEach(async ({ page }) => {
    cards = [
      card({ id: 1, title: 'Order name cards' }),
      card({ id: 2, title: 'Fix the booth banner', status: 'in_progress', priority: 'high', due_date: '2020-01-01', position: 1 }),
      card({ id: 3, title: 'Print the flyers', status: 'review', due_date: dateOnlyIn(1), position: 1, checklist: [{ id: 'a', text: 'Proof', done: true }, { id: 'b', text: 'Print', done: false }], labels: ['event', 'print', 'rush'], recurrence: 'weekly', comment_count: 2 }),
      card({ id: 4, title: 'Recent win', status: 'done', completed_at: new Date().toISOString(), position: 1 }),
    ]
    const older = card({ id: 5, title: 'Old finished job', status: 'done', completed_at: '2020-01-01T00:00:00Z', position: 2 })
    created = []
    moved = []
    cardRequests = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/labels': route => json(route, ['event', 'print', 'rush']),
      'GET /team-board/cards': (route, url) => {
        cardRequests.push(url)
        const trimmed = url.searchParams.has('done_within_days')
        const due = url.searchParams.get('due')
        let list = trimmed ? cards : [...cards, older]
        if (due === 'overdue') list = list.filter(c => c.due_date === '2020-01-01')
        return json(route, list)
      },
      'POST /team-board/cards': (route) => {
        const body = route.request().postDataJSON()
        created.push(body)
        const saved = card({ id: 9, ...body, position: 2 })
        cards.push(saved)
        return json(route, saved, 201)
      },
      'PATCH /team-board/cards/1/move': (route) => {
        const body = route.request().postDataJSON()
        moved.push(body)
        cards[0] = { ...cards[0], status: body.status, position: 1 }
        return json(route, cards[0])
      },
      'PATCH /team-board/cards/3/move': (route) => {
        const body = route.request().postDataJSON()
        moved.push(body)
        cards[2] = { ...cards[2], status: body.status, recurrence: 'none', completed_at: new Date().toISOString() }
        cards.push(card({ id: 10, title: 'Print the flyers', status: 'todo', due_date: dateOnlyIn(8), position: 5, recurrence: 'weekly' }))
        return json(route, cards[2])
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

  test('the card face shows checklist progress, first two labels with +N, repeat, comments and a due-soon tone', async ({ page }) => {
    await page.goto('/crm/team-board')
    const review = page.getByTestId('pipeline-column-review')
    await expect(review.getByTestId('team-card-checklist-3')).toContainText('1/2')
    await expect(review.getByTestId('team-card-labels-3')).toContainText('event')
    await expect(review.getByTestId('team-card-labels-3')).toContainText('print')
    await expect(review.getByTestId('team-card-labels-3')).toContainText('+1')
    await expect(review.getByTestId('team-card-labels-3')).not.toContainText('rush')
    await expect(review.getByTestId('team-card-repeat-3')).toBeVisible()
    await expect(review.getByTestId('team-card-comments-3')).toContainText('2')
    await expect(review.getByTestId('team-card-due-3')).toHaveAttribute('data-tone', 'soon')
    await expect(page.locator('[data-cy="team-card-due-2"]:visible')).toHaveAttribute('data-tone', 'overdue')
  })

  test('Add card in a lane creates the card there', async ({ page }) => {
    await page.goto('/crm/team-board')
    await page.getByTestId('pipeline-add-review').click()
    const dialog = page.getByRole('dialog', { name: 'Add card' })
    await dialog.locator('input[data-cy="team-card-title"]').fill('Prepare audit pack')
    await dialog.getByTestId('team-card-save').click()

    await expect(page.getByTestId('pipeline-column-review').getByText('Prepare audit pack')).toBeVisible()
    expect(created).toHaveLength(1)
    expect(created[0]).toMatchObject({ title: 'Prepare audit pack', status: 'review', priority: 'medium', assignee_ids: [], due_date: null, labels: [], checklist: [], recurrence: 'none' })
  })

  test('the Move to menu sends the move and the card changes lane', async ({ page }) => {
    await page.goto('/crm/team-board')
    const todo = page.getByTestId('pipeline-column-todo')
    await todo.getByText('Order name cards').hover()
    await page.getByTestId('pipeline-move-team_card-1').click()
    await page.getByRole('menuitem', { name: 'Move to Done' }).click()

    await expect(page.getByTestId('pipeline-column-done').getByText('Order name cards')).toBeVisible()
    // The card moves on screen before the request goes out, so wait for it.
    await expect.poll(() => moved).toEqual([{ status: 'done' }])
  })

  test('done lanes are trimmed to 14 days until Show older done cards is clicked', async ({ page }) => {
    await page.goto('/crm/team-board')
    const done = page.getByTestId('pipeline-column-done')
    await expect(done.getByText('Recent win')).toBeVisible()
    await expect(done.getByText('Old finished job')).toHaveCount(0)
    expect(cardRequests[0]?.searchParams.get('done_within_days')).toBe('14')

    await done.getByTestId('team-board-toggle-older').click()
    await expect(done.getByText('Old finished job')).toBeVisible()
    expect(cardRequests.at(-1)?.searchParams.has('done_within_days')).toBe(false)

    await done.getByTestId('team-board-toggle-older').click()
    await expect(done.getByText('Old finished job')).toHaveCount(0)
    expect(cardRequests.at(-1)?.searchParams.get('done_within_days')).toBe('14')
  })

  test('the due pills send due= and keep it in the URL', async ({ page }) => {
    await page.goto('/crm/team-board')
    await page.getByTestId('team-board-due-overdue').click()
    await expect.poll(() => cardRequests.at(-1)?.searchParams.get('due')).toBe('overdue')
    await expect(page).toHaveURL(/due=overdue/)
    await expect(page.locator('[data-cy="team-card-title-2"]:visible')).toBeVisible()
    await expect(page.locator('[data-cy="team-card-title-1"]')).toHaveCount(0)

    await page.getByTestId('team-board-due-soon').click()
    await expect.poll(() => cardRequests.at(-1)?.searchParams.get('due')).toBe('soon')
    await page.getByTestId('team-board-due-all').click()
    await expect.poll(() => cardRequests.at(-1)?.searchParams.has('due')).toBe(false)
  })

  test('the label filter sends label= from the board labels', async ({ page }) => {
    await page.goto('/crm/team-board')
    await page.getByTestId('team-board-label-filter').click()
    await page.getByRole('option', { name: 'print' }).click()
    await expect.poll(() => cardRequests.at(-1)?.searchParams.get('label')).toBe('print')
    await expect(page).toHaveURL(/label=print/)
  })

  test('moving a repeating card into a done lane reloads the board and says the next one exists', async ({ page }) => {
    await page.goto('/crm/team-board')
    await expect(page.getByTestId('pipeline-column-review').getByText('Print the flyers')).toBeVisible()
    const before = cardRequests.length
    await page.getByTestId('pipeline-column-review').getByText('Print the flyers').hover()
    await page.getByTestId('pipeline-move-team_card-3').click()
    await page.getByRole('menuitem', { name: 'Move to Done' }).click()

    // exact: a new toast's text is briefly in the page twice (the toast, and a
    // screen-reader announcement prefixed "Notification").
    await expect(page.getByText('Next repeat created', { exact: true })).toBeVisible()
    expect(cardRequests.length).toBeGreaterThan(before)
    await expect(page.getByTestId('pipeline-column-todo').getByText('Print the flyers')).toBeVisible()
  })

  test('a failed move puts the card back and offers Reload board', async ({ page }) => {
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/cards': (route, url) => { cardRequests.push(url); return json(route, cards) },
      'PATCH /team-board/cards/1/move': route => route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: { code: 'CONFLICT', message: 'Lane changed' } }) }),
    })
    await page.goto('/crm/team-board')
    const todo = page.getByTestId('pipeline-column-todo')
    await todo.getByText('Order name cards').hover()
    await page.getByTestId('pipeline-move-team_card-1').click()
    await page.getByRole('menuitem', { name: 'Move to Done' }).click()

    await expect(page.getByText('Lane changed', { exact: true })).toBeVisible()
    await expect(todo.getByText('Order name cards')).toBeVisible()
    const before = cardRequests.length
    await page.getByRole('button', { name: 'Reload board' }).click()
    await expect.poll(() => cardRequests.length).toBeGreaterThan(before)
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
