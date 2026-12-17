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
  // A desktop browser with a PDF viewer (headless Chromium has none).
  await page.addInitScript(() => Object.defineProperty(navigator, 'pdfViewerEnabled', { get: () => true }))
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
  const notes = page.getByTestId('prospect-notes')
  await notes.click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Sent the proposal')
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveText(/Unsaved changes/)

  await bar.getByTestId('form-save-bar-discard').click()
  await expect(notes).toContainText('First call went well')
  await expect(notes).not.toContainText('Sent the proposal')
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveCount(0)
})

test('a browser that can\'t show PDFs inline gets a message and the buttons, not a blank frame', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'pdfViewerEnabled', { get: () => false }))
  await setup(page)
  await page.getByTestId('attachment-row').nth(0).getByTestId('attachment-open').click()
  const preview = page.getByRole('dialog', { name: 'proposal.pdf' })
  await expect(preview.getByTestId('file-preview-pdf-unsupported')).toBeVisible()
  await expect(preview.getByTestId('file-preview-pdf')).toHaveCount(0)
  await expect(preview.getByTestId('file-preview-new-tab')).toBeVisible()
})

test('Lead: LINE ID with its chat link, and the save bar once edited', async ({ page }) => {
  await signIn(page)
  const puts: Record<string, unknown>[] = []
  const LEAD = {
    id: 7, name: 'Pim', status: 'Contacted', source: 'Website', company_id: null, assigned_to: null, tags: [], position: 1,
    email: '', phone: '', line_id: 'pim.k', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
    classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
    location: '', budget_identified: false, created_at: now,
  }
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads/7': route => json(route, LEAD),
    'PUT /leads/7': async (route) => {
      const body = route.request().postDataJSON()
      puts.push(body)
      await json(route, { ...LEAD, ...body })
    },
  })
  await page.goto('/crm/leads/7')
  await expect(page.getByTestId('contact-action-line')).toHaveAttribute('href', 'https://line.me/ti/p/~pim.k')
  // The same sticky bottom save bar as Deal/Company: always there, and it
  // says so once something changed. No second Save at the top.
  const bar = page.getByTestId('form-save-bar')
  await expect(bar).toBeVisible()
  await expect(page.getByTestId('lead-save')).toHaveCount(1)
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveCount(0)

  await page.locator('input[name="line_id"]').fill('@pim.shop')
  await expect(bar.getByTestId('form-save-bar-dirty')).toBeVisible()
  await bar.getByTestId('lead-save').click()
  await expect.poll(() => puts.length).toBe(1)
  expect(puts[0]).toMatchObject({ line_id: '@pim.shop' })
  await expect(bar.getByTestId('form-save-bar-dirty')).toHaveCount(0)
})
