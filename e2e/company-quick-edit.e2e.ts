import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Quick edit: a Lead's linked Company is edited from the Lead page in a
// dialog. The save is a full PUT that keeps the fields the dialog doesn't
// show (tax ID, notes, tags…), and the picker shows the new name.
const now = new Date().toISOString()
const COMPANY = {
  id: 3, name: 'Palm Springs', industry: 'Tech', size: '', revenue_size: '', website: '', tags: [], notes: 'VIP',
  status: 'active', tax_id: '0105551234567', branch_code: '00000', province: 'เชียงใหม่', address: null,
  business_category: null, created_at: now, updated_at: now,
}
const LEAD = {
  id: 7, name: 'Pim', status: 'Nurturing', source: 'Website', company_id: 3, company_name: 'Palm Springs', assigned_to: null,
  tags: [], position: 1, email: '', phone: '', notes: '', business_unit: null, business_unit_item: null, converted_deal_id: null,
  classification: 'none', score: 18, score_band: 'cold', sales_ready: false, job_title: '', is_decision_maker: false,
  location: '', budget_identified: false, created_at: now,
}

test('edits the linked company from the Lead page', async ({ page }) => {
  let company: Record<string, unknown> = { ...COMPANY }
  const puts: Record<string, unknown>[] = []
  await signIn(page)
  await mockApi(page, {
    'GET /auth/me': route => json(route, ADMIN),
    'GET /leads/7': route => json(route, LEAD),
    'GET /companies/3': route => json(route, company),
    'GET /industry-options': route => json(route, [{ id: 1, name: 'Tech', is_active: true }]),
    'PUT /companies/3': async (route) => {
      const body = route.request().postDataJSON()
      puts.push(body)
      company = { ...company, ...body }
      await json(route, company)
    },
  })
  await page.goto('/crm/leads/7')

  await page.getByTestId('company-quick-edit-open').click()
  const dialog = page.getByRole('dialog', { name: 'Edit Company' })
  const name = dialog.getByRole('textbox').first()
  await expect(name).toHaveValue('Palm Springs')
  await name.fill('Palm Springs Resort')
  await dialog.getByTestId('company-quick-edit-save').click()

  await expect(dialog).toBeHidden()
  expect(puts).toHaveLength(1)
  expect(puts[0]).toMatchObject({ name: 'Palm Springs Resort', province: 'เชียงใหม่', tax_id: '0105551234567', notes: 'VIP', industry: 'Tech' })
  expect(puts[0]).not.toHaveProperty('registry')
  await expect(page.getByText('Company updated', { exact: true })).toBeVisible()
})
