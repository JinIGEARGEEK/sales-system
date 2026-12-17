import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Detail pages show a loading skeleton (not "not found") while their record
// is in flight, and the Log Activity modal waits for its save (optionally
// creating a follow-up Task on the same record) and stays open on failure.
const now = new Date().toISOString()
const CONTACT = { id: 1, name: 'Somchai Jaidee', company_id: 1, role_title: '', email: '', phone: '', tags: [], is_primary: false, created_at: now }
const COMPANY = { id: 1, name: 'Acme', industry: 'Tech', size: '', revenue_size: '', website: '', tags: [], notes: '', status: 'active', created_at: now, updated_at: now }

test.describe('Detail page loading', () => {
  test('shows the skeleton until the record arrives, then the record', async ({ page }) => {
    let release!: () => void
    const released = new Promise<void>((resolve) => { release = resolve })
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies/1': route => json(route, COMPANY),
      'GET /contacts/1': async (route) => {
        await released
        await json(route, CONTACT)
      },
    })

    await page.goto('/crm/contacts/1')
    await expect(page.getByTestId('detail-skeleton')).toBeVisible()
    await expect(page.getByText('Contact not found')).toBeHidden()

    release()
    await expect(page.getByRole('heading', { name: 'Somchai Jaidee' })).toBeVisible()
    await expect(page.getByTestId('detail-skeleton')).toBeHidden()
  })

  // A 500, not a 404: the axios plugin routes every 404 to /error404.
  test('shows "not found" once the fetch fails', async ({ page }) => {
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /contacts/99': route => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Server unavailable' } }) }),
    })

    await page.goto('/crm/contacts/99')
    await expect(page.getByText('Contact not found')).toBeVisible()
    await expect(page.getByTestId('detail-skeleton')).toBeHidden()
  })
})

test.describe('Inline activity composer', () => {
  let activityPosts: Array<Record<string, unknown>>
  let taskPosts: Array<Record<string, unknown>>
  let failActivity: boolean

  test.beforeEach(async ({ page }) => {
    activityPosts = []
    taskPosts = []
    failActivity = false
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /contacts/1': route => json(route, CONTACT),
      'GET /companies/1': route => json(route, COMPANY),
      'POST /activities': async (route) => {
        const body = route.request().postDataJSON()
        activityPosts.push(body)
        if (failActivity) {
          await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { message: 'Server unavailable' } }) })
          return
        }
        await json(route, { id: 50, created_by: 'Test Admin', ...body })
      },
      'POST /tasks': async (route) => {
        const body = route.request().postDataJSON()
        taskPosts.push(body)
        await json(route, { id: 60, status: 'pending', created_at: now, ...body })
      },
    })
  })

  test('logs a note inline and creates the follow-up task on the same record', async ({ page }) => {
    await page.goto('/crm/contacts/1')
    const composer = page.getByTestId('activity-composer')
    const note = composer.getByTestId('activity-notes')
    await expect(composer.getByTestId('activity-composer-options')).toBeHidden()

    await note.click()
    await expect(composer.getByTestId('activity-composer-options')).toBeVisible()
    await note.fill('Intro call')
    await note.press('Enter')
    await note.pressSequentially('She wants a demo next week')
    await composer.getByRole('checkbox', { name: 'Create follow-up task' }).click()
    await expect(composer.locator('input[name="follow_up_title"]')).toHaveValue('Follow up: Intro call')
    await composer.getByTestId('activity-save').click()

    await expect(page.getByText('Activity logged and follow-up task added', { exact: true })).toBeVisible()
    expect(activityPosts).toHaveLength(1)
    expect(activityPosts[0]).toMatchObject({ related_type: 'contact', related_id: 1, type: 'note', subject: '', notes: '<p>Intro call</p><p>She wants a demo next week</p>' })
    expect(taskPosts).toHaveLength(1)
    expect(taskPosts[0]).toMatchObject({ related_type: 'contact', related_id: 1, title: 'Follow up: Intro call', assigned_to: ADMIN.id })
    // Saved: the box empties and folds.
    await expect(note).toHaveText('')
    await expect(composer.getByTestId('activity-composer-options')).toBeHidden()
  })

  test('the type is optional: a picked one is sent, Ctrl/⌘ + Enter saves', async ({ page }) => {
    await page.goto('/crm/contacts/1')
    const composer = page.getByTestId('activity-composer')
    const note = composer.getByTestId('activity-notes')
    await note.click()
    await composer.getByTestId('activity-type').click()
    await page.getByRole('option', { name: 'Call' }).click()
    await note.fill('Called about pricing')
    await note.press('ControlOrMeta+Enter')

    await expect(page.getByText('Activity logged', { exact: true })).toBeVisible()
    expect(activityPosts).toHaveLength(1)
    expect(activityPosts[0]).toMatchObject({ type: 'call', notes: '<p>Called about pricing</p>' })
  })

  test('keeps the draft when the save fails', async ({ page }) => {
    failActivity = true
    await page.goto('/crm/contacts/1')
    const composer = page.getByTestId('activity-composer')
    const note = composer.getByTestId('activity-notes')
    await note.click()
    await note.fill('Intro call')
    await composer.getByTestId('activity-save').click()

    await expect(page.getByText('Server unavailable', { exact: true })).toBeVisible()
    await expect(note).toHaveText('Intro call')
    expect(activityPosts).toHaveLength(1)
    expect(taskPosts).toHaveLength(0)
  })
})

// The header's ⌘K / Ctrl+K hint has to actually focus global search
// (it silently did nothing while the exposed input ref was read wrongly).
test('⌘K / Ctrl+K focuses the global search', async ({ page }) => {
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
  })
  await page.goto('/crm/tasks')
  const search = page.getByRole('textbox', { name: 'Search all records' })
  await expect(search).toBeVisible()
  await expect(search).not.toBeFocused()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(search).toBeFocused()
})
