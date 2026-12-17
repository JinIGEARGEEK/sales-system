import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'
import { SEEDED_LANES, teamCard } from './team-board-support'

// Notes are rich text (FR-CRM-034): the editor writes sanitized HTML, the
// timeline/comments show it formatted, a legacy plain-text note still shows
// with its line breaks, and nothing in a stored note can run script.
const now = new Date().toISOString()
const PROSPECT = {
  id: 8, name: 'Yossapat R.', company_id: null, email: '', phone: '', line_id: null, source: 'Social Media', status: 'Engaging',
  assigned_to: null, business_unit: null, business_unit_item: null, tags: [], notes: '', converted_lead_id: null, created_at: now,
}
const MEMBERS = [
  { id: 1, name: 'Test Admin', email: 'admin@example.com', role: 'Admin', is_active: true },
  { id: 2, name: 'Ann Lee', email: 'ann@example.com', role: 'Sales Rep', is_active: true },
]
const activity = (id: number, notes: string, extra: Record<string, unknown> = {}) => ({
  id, type: 'note', subject: '', notes, related_type: 'prospect', related_id: 8, created_by: 'Test Admin', created_by_id: 1,
  created_at: new Date(Date.now() - id * 60_000).toISOString(), mentioned_user_ids: null, edited_at: null, ...extra,
})

test.describe('Activity composer on a record', () => {
  let posts: Array<Record<string, unknown>>
  let existing: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    posts = []
    existing = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, MEMBERS),
      'GET /prospects/8': route => json(route, PROSPECT),
      'GET /activities': route => json(route, existing),
      'POST /activities': async (route) => {
        const body = route.request().postDataJSON()
        posts.push(body)
        const saved = activity(50, body.notes, { mentioned_user_ids: body.mentioned_user_ids ?? null })
        existing = [saved, ...existing]
        await json(route, saved, 201)
      },
    })
  })

  test('bold text and a bullet list are saved as HTML and shown formatted', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    const editor = composer.getByTestId('activity-notes')
    await editor.click()
    await expect(composer.getByRole('toolbar')).toBeVisible()

    await page.keyboard.press('ControlOrMeta+b')
    await page.keyboard.type('Important')
    await page.keyboard.press('ControlOrMeta+b')
    await page.keyboard.press('Enter')
    await page.keyboard.type('- first point')
    await page.keyboard.press('Enter')
    await page.keyboard.type('second point')
    await expect(composer.getByTestId('rich-text-bulletList')).toHaveAttribute('aria-pressed', 'true')

    await composer.getByTestId('activity-save').click()
    await expect(page.getByText('Activity logged', { exact: true })).toBeVisible()
    expect(posts).toHaveLength(1)
    const notes = posts[0]!.notes as string
    expect(notes).toContain('<strong>Important</strong>')
    expect(notes).toContain('<ul>')
    expect(notes).toContain('<li><p>second point</p></li>')

    const shown = page.getByTestId('activity-note').first()
    await expect(shown.locator('strong')).toHaveText('Important')
    await expect(shown.locator('ul > li')).toHaveCount(2)
    // The composer folded and emptied.
    await expect(editor).toHaveText('')
  })

  test('toolbar buttons toggle marks and show their state', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    await composer.getByTestId('activity-notes').click()
    const bold = composer.getByTestId('rich-text-bold')
    await expect(bold).toHaveAttribute('aria-pressed', 'false')
    await bold.click()
    await expect(bold).toHaveAttribute('aria-pressed', 'true')
    await page.keyboard.type('bold words')
    await composer.getByTestId('rich-text-orderedList').click()
    await composer.getByTestId('activity-save').click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]!.notes).toBe('<ol><li><p><strong>bold words</strong></p></li></ol>')
  })

  test('adds a link from the popover and rejects a javascript: address', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    await composer.getByTestId('activity-notes').click()
    await page.keyboard.type('see docs')
    await page.keyboard.press('Shift+Home')
    await composer.getByTestId('rich-text-link').click()
    await page.getByTestId('rich-text-link-url').fill('javascript:alert(1)')
    await page.getByTestId('rich-text-link-apply').click()
    await expect(page.getByTestId('rich-text-link-error')).toBeVisible()
    await page.getByTestId('rich-text-link-url').fill('example.com/docs')
    await page.getByTestId('rich-text-link-apply').click()
    await composer.getByTestId('activity-save').click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]!.notes).toContain('href="https://example.com/docs"')
    expect(posts[0]!.notes).toContain('rel="noopener noreferrer nofollow"')
  })

  test('@ picks a teammate: the note has a mention span and mentioned_user_ids', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    const editor = composer.getByTestId('activity-notes')
    await editor.click()
    await page.keyboard.type('ping @an')
    const list = page.getByTestId('mention-suggestions')
    await expect(list).toBeVisible()
    await expect(list.getByTestId('mention-option-name')).toHaveText(['Ann Lee'])
    await expect(list).toHaveAttribute('role', 'listbox')
    await page.keyboard.press('Enter')
    await expect(list).toBeHidden()
    await expect(composer.getByTestId('mention-hint')).toContainText('Ann Lee')
    await page.keyboard.type('thanks')

    await composer.getByTestId('activity-save').click()
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]!.mentioned_user_ids).toEqual([2])
    expect(posts[0]!.notes).toContain('<span data-mention="2">@Ann Lee</span>')
    await expect(page.getByTestId('activity-note').first().locator('span[data-mention="2"]')).toHaveText('@Ann Lee')
  })

  test('Esc closes the suggestions without folding the composer, and an email address opens none', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    await composer.getByTestId('activity-notes').click()
    await page.keyboard.type('mail ann@example.com ')
    await expect(page.getByTestId('mention-suggestions')).toHaveCount(0)
    await page.keyboard.type('and @')
    await expect(page.getByTestId('mention-suggestions')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('mention-suggestions')).toBeHidden()
    await expect(composer.getByTestId('activity-composer-options')).toBeVisible()
  })

  test('Ctrl/Cmd + Enter saves and adds no line break; Shift + Enter does', async ({ page }) => {
    await page.goto('/crm/prospects/8')
    const composer = page.getByTestId('activity-composer')
    await composer.getByTestId('activity-notes').click()
    await page.keyboard.type('one')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('two')
    await page.keyboard.press('ControlOrMeta+Enter')
    await expect.poll(() => posts.length).toBe(1)
    expect(posts[0]!.notes).toBe('<p>one<br>two</p>')
  })
})

test.describe('Stored notes', () => {
  test('a legacy plain-text note keeps its line breaks; a stored script, onerror and javascript: link render inert', async ({ page }) => {
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /prospects/8': route => json(route, PROSPECT),
      'GET /activities': route => json(route, [
        activity(1, 'Legacy line 1\nLegacy line 2 <3\n\nSecond paragraph'),
        activity(2, '<p>Safe <em>text</em></p><script>window.__xss = 1</script><img src="x" onerror="window.__xss = 1"><a href="javascript:window.__xss = 1" onclick="window.__xss = 1">click</a><p style="position:fixed" onmouseover="window.__xss = 1">styled</p>'),
        activity(3, '<p>Heading below</p><h2>Plan</h2><blockquote>quoted</blockquote><pre><code>x = 1</code></pre>'),
      ]),
    })
    await page.goto('/crm/prospects/8')
    const notes = page.getByTestId('activity-note')
    await expect(notes).toHaveCount(3)

    const legacy = notes.nth(0)
    await expect(legacy.locator('p')).toHaveCount(2)
    await expect(legacy.locator('p').first().locator('br')).toHaveCount(1)
    await expect(legacy).toContainText('Legacy line 2 <3')
    const lines = await legacy.evaluate(el => (el as HTMLElement).innerText)
    expect(lines).toContain('Legacy line 1\nLegacy line 2')

    const hostile = notes.nth(1)
    await expect(hostile.locator('em')).toHaveText('text')
    await expect(hostile.locator('script, img, [onclick], [onmouseover], [style]')).toHaveCount(0)
    const link = hostile.locator('a')
    await expect(link).toHaveText('click')
    expect(await link.getAttribute('href')).toBeNull()
    await link.click({ force: true })
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()

    const rich = notes.nth(2)
    await expect(rich.locator('h2')).toHaveText('Plan')
    await expect(rich.locator('blockquote')).toHaveText('quoted')
    await expect(rich.locator('pre code')).toHaveText('x = 1')
  })

  test('a long formatted note still folds to 4 lines with Show more', async ({ page }) => {
    await signIn(page)
    const items = Array.from({ length: 12 }, (_, i) => `<li>Point ${i + 1}: discussed the ordering app</li>`).join('')
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /prospects/8': route => json(route, PROSPECT),
      'GET /activities': route => json(route, [activity(1, `<p>Summary</p><ul>${items}</ul>`)]),
    })
    await page.goto('/crm/prospects/8')
    const note = page.getByTestId('activity-note')
    const toggle = page.getByTestId('clamped-text-toggle')
    await expect(toggle).toHaveText(/Show more/)
    expect((await note.boundingBox())!.height).toBeLessThan(5 * 20)
    await toggle.click()
    await expect(toggle).toHaveText(/Show less/)
    expect((await note.boundingBox())!.height).toBeGreaterThan(12 * 20)
  })
})

test.describe('Log Activity modal', () => {
  test('an empty editor blocks Save with the required error', async ({ page }) => {
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, MEMBERS),
    })
    await page.goto('/crm/activities')
    await page.getByTestId('table-empty-action').click()
    const dialog = page.getByRole('dialog', { name: 'Log Activity' })
    await expect(dialog.getByTestId('activity-notes')).toBeVisible()
    await dialog.getByTestId('activity-save').click()
    await expect(dialog.getByTestId('error-input-activity-notes')).toBeVisible()
    await expect(dialog.getByTestId('activity-notes')).toHaveAttribute('aria-invalid', 'true')

    // Typing then deleting everything is empty again: `<p></p>` never counts as text.
    await dialog.getByTestId('activity-notes').click()
    await page.keyboard.type('x')
    await page.keyboard.press('Backspace')
    await dialog.getByTestId('activity-save').click()
    await expect(dialog.getByTestId('error-input-activity-notes')).toBeVisible()
  })
})

test.describe('Team Board comments', () => {
  test('a numbered list is posted as HTML and shown as a list', async ({ page }) => {
    const posted: Array<Record<string, unknown>> = []
    const comments: Array<Record<string, unknown>> = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, MEMBERS),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/labels': route => json(route, []),
      'GET /team-board/cards': route => json(route, [teamCard({ id: 1, title: 'Plan the roadshow' })]),
      'GET /team-board/cards/1/comments': route => json(route, comments),
      'POST /team-board/cards/1/comments': (route) => {
        const body = route.request().postDataJSON()
        posted.push(body)
        const saved = { id: 2, card_id: 1, body: body.body, author_id: 1, mentioned_user_ids: body.mentioned_user_ids ?? [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() }
        comments.push(saved)
        return json(route, saved, 201)
      },
    })
    await page.goto('/crm/team-board')
    await page.getByTestId('pipeline-card-team_card-1').click()
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    await dialog.getByRole('tab', { name: 'Comments' }).click()

    await dialog.getByTestId('team-card-comment-input').click()
    await page.keyboard.type('1. book the venue')
    await page.keyboard.press('Enter')
    await page.keyboard.type('send invites')
    await dialog.getByTestId('team-card-comment-post').click()

    await expect(dialog.getByTestId('team-card-comment')).toHaveCount(1)
    expect(posted).toHaveLength(1)
    expect(posted[0]!.body).toBe('<ol><li><p>book the venue</p></li><li><p>send invites</p></li></ol>')
    await expect(dialog.getByTestId('team-card-comment-body').locator('ol > li')).toHaveText(['book the venue', 'send invites'])
  })
})

test.describe('Descriptions', () => {
  test('a Team Board card description is written with the editor and saved as HTML', async ({ page }) => {
    const patches: Array<Record<string, unknown>> = []
    let card = teamCard({ id: 1, title: 'Plan the roadshow', description: 'Legacy line 1\nLegacy line 2' })
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, MEMBERS),
      'GET /team-board/lanes': route => json(route, SEEDED_LANES),
      'GET /team-board/labels': route => json(route, []),
      'GET /team-board/cards': route => json(route, [card]),
      'PATCH /team-board/cards/1': (route) => {
        const body = route.request().postDataJSON()
        patches.push(body)
        card = { ...card, ...body }
        return json(route, card)
      },
    })
    await page.goto('/crm/team-board')
    await page.getByTestId('pipeline-card-team_card-1').click()
    const dialog = page.getByRole('dialog', { name: 'Edit card' })
    const editor = dialog.getByTestId('team-card-description')
    // Legacy text opens as paragraphs; no @ suggestions in a description.
    await expect(editor).toContainText('Legacy line 1')
    await editor.fill('Bring the banners')
    await page.keyboard.press('ControlOrMeta+b')
    await page.keyboard.type(' and flyers')
    await page.keyboard.type(' @')
    await expect(page.getByTestId('mention-suggestions')).toHaveCount(0)
    await dialog.getByTestId('team-card-save').click()
    await expect.poll(() => patches.length).toBe(1)
    expect(patches[0]!.description).toContain('<strong> and flyers @</strong>')
  })

  test('a task description shows as one plain line in the list', async ({ page }) => {
    await signIn(page)
    const task = {
      id: 1, title: 'Prepare demo', description: '<p>Bring <strong>samples</strong></p><ul><li>laptop</li></ul>', due_date: new Date().toISOString(),
      status: 'pending', priority: 'medium', assigned_to: null, related_type: 'company', related_id: 1, campaign_id: null, created_at: now,
    }
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies': route => json(route, [{ id: 1, name: 'Acme Corp', status: 'active', tags: [], created_at: now, updated_at: now }]),
      'GET /tasks': route => json(route, [task]),
    })
    await page.goto('/crm/tasks')
    const row = page.getByText('Prepare demo').first()
    await expect(row).toBeVisible()
    await expect(page.getByText('Bring samples').first()).toBeVisible()
    await expect(page.getByText('<strong>')).toHaveCount(0)
  })
})
