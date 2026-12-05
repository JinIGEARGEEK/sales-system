import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Closing a job (2026-12-05): Completed only through Close job, with a note
// and an optional evidence file; Sales can do it too.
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
