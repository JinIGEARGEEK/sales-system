import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Closing a job (2026-12-05): Completed only through Close job, with a note
// and optional evidence files (up to 5); Sales can do it too.
const PROJECT = {
  id: 5, company_id: 1, deal_id: 31, name: 'Website Revamp', status: 'In Progress', company_name: 'Acme Co',
  start_date: '2026-10-01T00:00:00Z', target_end_date: null, expected_proposal_date: null, expected_start_date: null,
  production_reference: null, notes: '', completion_note: '', completion_file_url: null, completion_file_name: null,
  completed_at: null, completed_by: null,
}

test.describe('Close job', () => {
  let completeBodies: string[]

  test.beforeEach(async ({ page }) => {
    completeBodies = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /team-members': route => json(route, [{ id: 1, name: 'Test Admin', role: 'Admin', is_active: true }]),
      'GET /projects': route => json(route, [PROJECT]),
      'POST /projects/5/complete': (route) => {
        completeBodies.push(route.request().postDataBuffer()?.toString('latin1') ?? '')
        return json(route, {
          ...PROJECT, status: 'Completed', completion_note: 'Signed off', completion_file_url: '/uploads/a.pdf',
          completion_file_name: 'acceptance.pdf', completed_at: '2026-12-05T04:00:00Z', completed_by: 1,
        })
      },
    })
  })

  test('the status select no longer offers Completed', async ({ page }) => {
    await page.goto('/crm/projects')
    await page.getByRole('row', { name: /Website Revamp/ }).getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Edit' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.locator('[role="combobox"][data-cy="project-status"]').click()
    await expect(page.getByRole('option', { name: 'In Progress' })).toBeVisible()
    await expect(page.getByRole('option', { name: 'Completed' })).toHaveCount(0)
    await page.keyboard.press('Escape')
    await expect(dialog.getByTestId('project-close-job')).toBeVisible()
  })

  test('needs a note, then marks the job Completed', async ({ page }) => {
    await page.goto('/crm/projects')
    await page.getByRole('row', { name: /Website Revamp/ }).getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Close job' }).click()
    const dialog = page.getByRole('dialog', { name: 'Close job' })

    await dialog.getByTestId('complete-project-save').click()
    expect(completeBodies).toHaveLength(0)

    await dialog.getByLabel('Closing note').fill('Signed off')
    await dialog.getByTestId('complete-project-file').setInputFiles({ name: 'acceptance.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await dialog.getByTestId('complete-project-save').click()

    await expect.poll(() => completeBodies.length).toBe(1)
    expect(completeBodies[0]).toContain('Signed off')
    expect(completeBodies[0]).toContain('acceptance.pdf')
    await expect(dialog).toBeHidden()
    await expect(page.getByText('Job closed').first()).toBeVisible()
    await expect(page.getByRole('row', { name: /Website Revamp/ })).toContainText('Completed')
  })

  test('takes up to 5 evidence files, 20 MB each, sent in one request', async ({ page }) => {
    await page.goto('/crm/projects')
    await page.getByRole('row', { name: /Website Revamp/ }).getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Close job' }).click()
    const dialog = page.getByRole('dialog', { name: 'Close job' })
    await dialog.getByLabel('Closing note').fill('Handed over')

    const pdf = (name: string, size = 16) => ({ name, mimeType: 'application/pdf', buffer: Buffer.alloc(size, '%PDF-1.4 ') })
    const picker = dialog.getByTestId('complete-project-file')
    await picker.setInputFiles([pdf('a.pdf'), pdf('b.pdf'), pdf('too-big.pdf', 20 * 1024 * 1024 + 1)])
    await expect(dialog.getByText('Not added, over 20 MB: too-big.pdf.')).toBeVisible()
    await expect(dialog.getByTestId('complete-project-file-list').locator('li')).toHaveCount(2)

    // Picking again adds to the list; a sixth file is left out.
    await picker.setInputFiles([pdf('c.pdf'), pdf('d.pdf'), pdf('e.pdf'), pdf('f.pdf')])
    await expect(dialog.getByTestId('complete-project-file-list').locator('li')).toHaveCount(5)
    await expect(dialog.getByText('Up to 5 files per upload; the rest were not added.')).toBeVisible()
    await expect(picker).toHaveCount(0) // full: the drop zone is gone

    await dialog.getByRole('button', { name: 'Remove c.pdf' }).click()
    await expect(dialog.getByTestId('complete-project-file-list').locator('li')).toHaveCount(4)

    await dialog.getByTestId('complete-project-save').click()
    await expect.poll(() => completeBodies.length).toBe(1)
    const parts = completeBodies[0]!.match(/name="file"; filename="[^"]+"/g) ?? []
    expect(parts).toEqual(['a.pdf', 'b.pdf', 'd.pdf', 'e.pdf'].map(n => `name="file"; filename="${n}"`))
    await expect(dialog).toBeHidden()
  })

  test('the evidence file is optional', async ({ page }) => {
    await page.goto('/crm/projects')
    await page.getByRole('row', { name: /Website Revamp/ }).getByRole('button', { name: 'Actions' }).click()
    await page.getByRole('menuitem', { name: 'Close job' }).click()
    const dialog = page.getByRole('dialog', { name: 'Close job' })
    await dialog.getByLabel('Closing note').fill('Small fix, confirmed by phone')
    await dialog.getByTestId('complete-project-save').click()

    await expect.poll(() => completeBodies.length).toBe(1)
    expect(completeBodies[0]).toContain('Small fix, confirmed by phone')
    expect(completeBodies[0]).not.toContain('filename=')
    await expect(dialog).toBeHidden()
  })
})
