import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Lead, Potential Customer and Company notes are rich text (like Activity
// notes): the form edits them with the editor and sends sanitized-HTML-ready
// markup, a legacy plain-text note opens as written and is resent untouched
// until the user edits it, and the Company preview shows it formatted.
const COMPANY = {
  id: 1, name: 'Acme Corp', industry: 'Software', size: '', revenue_size: '', website: 'https://acme.test',
  tags: [], notes: 'Key account', status: 'active', legal_name: 'Acme Corp Co., Ltd.', address: '1 Silom Rd',
  tax_id: null, branch_code: null, postal_code: null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', last_activity_at: null,
}

test.describe('Company notes editor', () => {
  let puts: Array<Record<string, unknown>>

  test.beforeEach(async ({ page }) => {
    puts = []
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies/1': route => json(route, COMPANY),
      'PUT /companies/1': async (route) => {
        const body = route.request().postDataJSON()
        puts.push(body)
        await json(route, { ...COMPANY, ...body })
      },
    })
  })

  test('a legacy plain note opens as written and is resent unchanged', async ({ page }) => {
    await page.goto('/crm/companies/1')
    await expect(page.getByTestId('company-notes')).toContainText('Key account')
    await page.getByTestId('company-save').click()
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0]!.notes).toBe('Key account')
  })

  test('formatting a note saves it as HTML', async ({ page }) => {
    await page.goto('/crm/companies/1')
    const editor = page.getByTestId('company-notes')
    await editor.click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.press('Enter')
    await page.keyboard.press('ControlOrMeta+b')
    await page.keyboard.type('Renews in March')
    await page.getByTestId('company-save').click()
    await expect.poll(() => puts.length).toBe(1)
    const notes = puts[0]!.notes as string
    expect(notes).toContain('Key account')
    expect(notes).toContain('<strong>Renews in March</strong>')
  })
})
