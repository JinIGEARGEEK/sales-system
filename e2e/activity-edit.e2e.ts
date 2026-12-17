import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// The author edits their own activity in place on the timeline; someone
// else's has no pencil. A long link in a note wraps inside the card.
const now = new Date().toISOString()
const PROSPECT = {
  id: 8, name: 'Yossapat R.', company_id: null, email: '', phone: '', line_id: null, source: 'Social Media', status: 'Engaging',
  assigned_to: null, business_unit: null, business_unit_item: null, tags: [], notes: '', converted_lead_id: null, created_at: now,
}
const LINK = 'https://minutes.example.com/sessions/cmvakkh13000902n1pasd7x9q2r8t5u4w3y6z1a0b2c4d6e8f'
const activity = (id: number, createdById: number, createdBy: string, notes: string) => ({
  id, type: 'meeting', subject: '', notes, related_type: 'prospect', related_id: 8, created_by: createdBy, created_by_id: createdById,
  created_at: new Date(Date.now() - id * 60_000).toISOString(), mentioned_user_ids: null, edited_at: null,
})

test('the author edits their own activity in place', async ({ page }) => {
  let sent: Record<string, unknown> | undefined
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /prospects/8': route => json(route, PROSPECT),
    'GET /activities': route => json(route, [
      activity(1, ADMIN.id, 'Test Admin', `Kickoff with the client\n${LINK}`),
      activity(2, 99, 'Somchai Jaidee', 'Their note'),
    ]),
    'PUT /activities/1': (route) => {
      sent = route.request().postDataJSON()
      return json(route, { ...activity(1, ADMIN.id, 'Test Admin', sent!.notes as string), type: sent!.type, edited_at: new Date().toISOString() })
    },
  })
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/crm/prospects/8')

  const notes = page.getByTestId('activity-note')
  await expect(notes).toHaveCount(2)
  // The long link wraps: the note is no wider than its timeline column.
  const noteBox = (await notes.first().boundingBox())!
  const scroll = await notes.first().evaluate(el => el.scrollWidth - el.clientWidth)
  expect(scroll).toBeLessThanOrEqual(0)
  expect(noteBox.width).toBeLessThan(1280)

  // Only the author's entry has the pencil.
  await expect(page.getByTestId('activity-edit')).toHaveCount(1)
  await page.getByTestId('activity-edit').click()
  const box = page.getByTestId('activity-edit-notes')
  // A legacy plain-text note opens in the editor as paragraphs with its line break.
  await expect(box).toContainText('Kickoff with the client')
  await expect(box).toContainText(LINK)
  await box.fill('Kickoff with the client, agreed on phase 1')

  // Cancel leaves it as it was.
  await page.getByTestId('activity-edit-cancel').click()
  await expect(page.getByTestId('activity-editor')).toHaveCount(0)
  await expect(notes.first()).toContainText(LINK)

  await page.getByTestId('activity-edit').click()
  await box.fill('Kickoff with the client, agreed on phase 1')
  await page.getByTestId('activity-edit-save').click()
  await expect(page.getByText('Activity updated', { exact: true })).toBeVisible()
  expect(sent).toMatchObject({ type: 'meeting', subject: '', notes: '<p>Kickoff with the client, agreed on phase 1</p>' })
  await expect(page.getByTestId('activity-editor')).toHaveCount(0)
  await expect(page.getByTestId('activity-note').first()).toHaveText('Kickoff with the client, agreed on phase 1')
  await expect(page.getByTestId('activity-edited')).toHaveCount(1)
})
