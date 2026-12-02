import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// FlowAccount address-book import (CrmImportContactsModal): tax ID, branch,
// postal code and address go into the Company's own fields (not notes); an
// existing Company is matched by tax ID + branch even under another name and
// only has its blanks filled in, through a full-record PUT.
const EXISTING = {
  id: 5, name: 'Acme', industry: 'Software', size: '', revenue_size: '', website: '', tags: [], notes: 'VIP',
  status: 'active', legal_name: null, address: null, tax_id: '0105512345671', branch_code: '00000', postal_code: null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', last_activity_at: null,
}

const CSV = [
  'สมุดรายชื่อ',
  'ประเภท,ชื่อธุรกิจ/ชื่อบุคคล,ที่อยู่,รหัสไปรษณีย์,เลขผู้เสียภาษี,รหัสสาขา,สำนักงาน/สาขา,ชื่อผู้ติดต่อ,อีเมล',
  'ลูกค้า,บริษัท แอคมี จำกัด,1 Silom Rd,10500,0-1055-12345-67-1,0,สำนักงานใหญ่,,',
  'ลูกค้า,Beta Co,9 Rama 4,1050,0107537000017,,สำนักงานใหญ่,Somchai,somchai@beta.test',
].join('\n') // BOM added below: SheetJS reads a BOM-less CSV as Latin-1

test('imports tax fields into Company columns and matches by tax ID', async ({ page }) => {
  const posts: Array<Record<string, unknown>> = []
  const puts: Array<Record<string, unknown>> = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /companies': (route, url) => json(route, url.searchParams.get('tax_id') === EXISTING.tax_id && url.searchParams.get('branch_code') === '00000' ? [EXISTING] : []),
    'POST /companies': async (route) => {
      const body = route.request().postDataJSON()
      posts.push(body)
      await json(route, { ...body, id: 6 })
    },
    'PUT /companies/5': async (route) => {
      const body = route.request().postDataJSON()
      puts.push(body)
      await json(route, { ...EXISTING, ...body })
    },
    'POST /contacts': route => json(route, { id: 1, company_id: 6, name: 'Somchai', tags: [], created_at: '2026-01-01' }),
  })
  await page.goto('/crm/companies')
  await page.getByTestId('import-menu').click()
  await page.getByRole('menuitem', { name: 'From a FlowAccount address book' }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'contacts.csv', mimeType: 'text/csv', buffer: Buffer.from(`\uFEFF${CSV}`) })
  await expect(page.getByText(/1 new companies to create \(1 already exist/)).toBeVisible()
  await page.getByTestId('import-contacts-confirm').click()

  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0]).toMatchObject({
    name: 'Beta Co', address: '9 Rama 4', tax_id: '0107537000017', branch_code: '00000', postal_code: null,
  })
  // The malformed postal code is kept in notes; the mapped values aren't.
  expect(posts[0]!.notes).toContain('รหัสไปรษณีย์: 1050')
  expect(posts[0]!.notes).not.toContain('เลขผู้เสียภาษี')
  expect(posts[0]!.notes).not.toContain('ที่อยู่')

  expect(puts).toHaveLength(1)
  expect(puts[0]).toMatchObject({ name: 'Acme', industry: 'Software', notes: 'VIP', tax_id: EXISTING.tax_id, branch_code: '00000', postal_code: '10500', address: '1 Silom Rd' })
})

// Generic import (CrmImportMappedModal): any file's columns are matched to
// Company/Contact fields by header (EN or TH), invalid rows are flagged and
// held back, and only the valid, mapped rows go to POST /companies/import/rows.
const GENERIC_CSV = [
  'ชื่อบริษัท,Website,Contact Person,E-mail,Mobile,Position,Notes',
  'Acme,acme.co.th,Ann Lee,ann@acme.co.th,081-234-5678,owner,VIP',
  'Beta,,Bob,not-an-email,,,',
  'Gamma,,,,,,',
].join('\n')

test('maps any file\'s columns, holds back invalid rows and shows the result', async ({ page }) => {
  const bodies: Array<{ rows: Array<Record<string, unknown>> }> = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /admin/job-titles': route => json(route, [{ id: 1, name: 'Owner', is_active: true, created_at: '2026-01-01' }]),
    'POST /companies/import/rows': async (route) => {
      bodies.push(route.request().postDataJSON())
      await json(route, {
        companies: { created: 1, updated: 1 },
        contacts: { created: 1, updated: 0 },
        skipped: 0,
        failed: 0,
        errors: [],
      })
    },
  })
  await page.goto('/crm/companies')
  await page.getByTestId('import-menu').click()
  await page.getByRole('menuitem', { name: 'From a CSV or Excel file' }).click()
  await page.getByTestId('import-mapped-file').setInputFiles({ name: 'leads.csv', mimeType: 'text/csv', buffer: Buffer.from(`\uFEFF${GENERIC_CSV}`) })

  // Suggested by header; the unknown "Notes" column is left out.
  await expect(page.getByTestId('import-mapped-target-0')).toContainText('Company name')
  await expect(page.getByTestId('import-mapped-target-3')).toContainText('Contact email')
  await expect(page.getByTestId('import-mapped-target-5')).toContainText('Contact job title')
  await expect(page.getByTestId('import-mapped-target-6')).toContainText('Don\'t import')
  await expect(page.getByTestId('import-mapped-invalid')).toContainText('2 of 3 rows are ready to import.')
  await expect(page.getByTestId('import-mapped-invalid')).toContainText('Row 3: Email is not a valid email address')

  await page.getByTestId('import-mapped-confirm').click()
  await expect.poll(() => bodies.length).toBe(1)
  expect(bodies[0]!.rows).toEqual([
    {
      row: 2,
      company: { name: 'Acme', website: 'acme.co.th', industry: '', address: '' },
      contact: { name: 'Ann Lee', email: 'ann@acme.co.th', phone: '081-234-5678', role_title: 'Owner' },
    },
    { row: 4, company: { name: 'Gamma', website: '', industry: '', address: '' } },
  ])
  await expect(page.getByTestId('import-mapped-result-created')).toContainText('2')
  await expect(page.getByTestId('import-mapped-result-skipped')).toContainText('1')
  await expect(page.getByTestId('import-mapped-result-errors')).toContainText('Row 3: Email is not a valid email address')
})
