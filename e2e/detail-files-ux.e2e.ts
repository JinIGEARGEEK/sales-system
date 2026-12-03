import { expect, test, type Page } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// A Potential Customer's detail page: files open in an in-app preview, a
// file the server lost is flagged and can be uploaded again, contact values
// become one-click links, and the save bar tracks unsaved edits.
const now = new Date().toISOString()
const PROSPECT = {
  id: 8, name: 'Yossapat R.', company_id: null, email: 'pim@example.com', phone: '062-171-6163', line_id: '@igeargeek',
  source: 'Social Media', status: 'Engaging', assigned_to: null, business_unit: null, business_unit_item: null,
  tags: [], notes: 'First call went well', converted_lead_id: null, created_at: now,
}
const attachment = (id: number, fileName: string, mime: string, extra: Record<string, unknown> = {}) => ({
  id, related_type: 'prospect', related_id: 8, category: 'Quotation', file_name: fileName, file_url: `/uploads/${id}-${fileName}`,
  external_url: null, file_size: 10, mime_type: mime, caption: null, uploaded_by: ADMIN.id, created_at: now, ...extra,
})
const PDF = attachment(1, 'proposal.pdf', 'application/pdf')
const GONE = attachment(2, 'dashboard.pdf', 'application/pdf', { caption: 'test' })
const PHOTO = attachment(3, 'site.png', 'image/png')
// 1×1 PNG.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

async function setup (page: Page) {
  let attachments = [PDF, GONE, PHOTO]
  const removed: number[] = []
  const uploads: string[] = []
  await signIn(page)
  await page.route(/\/uploads\//, async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path.endsWith('2-dashboard.pdf')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":{"message":"File not found"}}' })
    if (path.endsWith('.png')) return route.fulfill({ status: 200, contentType: 'image/png', body: PNG })
    return route.fulfill({ status: 200, contentType: 'application/pdf', body: '%PDF-1.4 test' })
  })
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /prospects/8': route => json(route, PROSPECT),
    'GET /attachments': route => json(route, attachments),
    'POST /attachments': async (route) => {
      uploads.push(route.request().postData() ?? '')
      const created = attachment(9, 'dashboard-v2.pdf', 'application/pdf', { caption: 'test' })
      attachments = [...attachments, created]
      await json(route, created, 201)
    },
    'DELETE /attachments/2': async (route) => {
      removed.push(2)
      attachments = attachments.filter(a => a.id !== 2)
      await route.fulfill({ status: 204 })
    },
  })
  await page.goto('/crm/prospects/8')
  return { removed, uploads }
}

test('files: preview in the app, thumbnail, and upload again when the server lost one', async ({ page }) => {
  const { removed, uploads } = await setup(page)
  const rows = page.getByTestId('attachment-row')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(2).getByTestId('attachment-thumb')).toBeVisible()

  await rows.nth(0).getByTestId('attachment-open').click()
  const preview = page.getByRole('dialog', { name: 'proposal.pdf' })
  await expect(preview.getByTestId('file-preview-pdf')).toBeVisible()
  await expect(preview.getByTestId('file-preview-download')).toHaveAttribute('download', 'proposal.pdf')
  await preview.getByTestId('file-preview-close').click()
  await expect(preview).toBeHidden()

  await rows.nth(1).getByTestId('attachment-open').click()
  await expect(page.getByText('This file is no longer on the server. Upload it again', { exact: true })).toBeVisible()
  const missing = rows.nth(1).getByTestId('attachment-missing')
  await expect(missing).toBeVisible()

  const chooser = page.waitForEvent('filechooser')
  await missing.getByTestId('attachment-upload-again').click()
  await (await chooser).setFiles({ name: 'dashboard-v2.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 new') })
  await expect(page.getByText('File replaced', { exact: true })).toBeVisible()
  expect(removed).toEqual([2])
  expect(uploads[0]).toContain('name="category"\r\n\r\nQuotation')
  expect(uploads[0]).toContain('name="caption"\r\n\r\ntest')
  await expect(page.getByTestId('attachment-missing')).toHaveCount(0)
})

test('contact links and the save bar', async ({ page }) => {
  await setup(page)
  await expect(page.getByTestId('contact-action-phone')).toHaveAttribute('href', 'tel:0621716163')
  await expect(page.getByTestId('contact-action-email')).toHaveAttribute('href', 'mailto:pim@example.com')
  await expect(page.getByTestId('contact-action-line')).toHaveAttribute('href', 'https://line.me/R/ti/p/%40igeargeek')

  const bar = page.getByTestId('form-save-bar')
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveCount(0)
  const notes = page.locator('form', { has: bar }).locator('textarea[name="notes"]')
  await notes.fill('First call went well\nSent the proposal')
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveText(/Unsaved changes/)

  await bar.getByTestId('form-save-bar-discard').click()
  await expect(notes).toHaveValue('First call went well')
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveCount(0)
})
