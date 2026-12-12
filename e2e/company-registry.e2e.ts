import { expect, test } from '@playwright/test'
import { ADMIN, json, mockApi, signIn } from './support'

// Official registry (DBD) lookup on the Company forms (CrmCompanyRegistryLookup)
// and the stored snapshot card on the detail page (CrmCompanyRegistryCard):
// the preview fills only ticked fields, saving the looked-up tax ID stores the
// snapshot (POST /companies/:id/registry/refresh), and a not-found answer is
// explained inline.
const PTT = '0107544000108'
const UNKNOWN = '0105559999996'
const REGISTRY = {
  source: 'dbd', juristic_id: PTT, name_th: 'บริษัท ปตท. จำกัด (มหาชน)', name_en: 'PTT PUBLIC COMPANY LIMITED',
  juristic_type: 'บริษัทมหาชนจำกัด', status: 'ยังดำเนินกิจการอยู่', operating: true, registered_on: '2001-10-01',
  registered_capital: 28572457250, paid_up_capital: null, branch_name: '', head_office: true,
  objective_code: '06100', objective_th: 'การผลิตน้ำมันดิบ', objective_en: '',
  address: '555 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร',
  sub_district: 'จตุจักร', district: 'จตุจักร', province: 'กรุงเทพมหานคร', checked_at: '2026-12-03T03:00:00Z',
}
const COMPANY = {
  id: 1, name: 'PTT', industry: 'Energy', size: '', revenue_size: '', website: '', tags: [], notes: '',
  status: 'active', legal_name: null, address: null, tax_id: null, branch_code: null, postal_code: null,
  custom_fields: {}, registry: null as typeof REGISTRY | null,
  created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', last_activity_at: null,
}

test.describe('Company registry lookup', () => {
  let company: typeof COMPANY & Record<string, unknown>
  let puts: Array<Record<string, unknown>>
  let refreshes: number

  test.beforeEach(async ({ page }) => {
    company = { ...COMPANY }
    puts = []
    refreshes = 0
    await signIn(page)
    await mockApi(page, {
      'GET /auth/me': route => json(route, ADMIN),
      'GET /companies/1': route => json(route, company),
      'GET /companies/registry-lookup': (route, url) => url.searchParams.get('tax_id') === PTT
        ? json(route, REGISTRY)
        : route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ error: { code: 'REGISTRY_NOT_FOUND', message: 'not found' } }) }),
      'PUT /companies/1': async (route) => {
        const body = route.request().postDataJSON()
        puts.push(body)
        company = { ...company, ...body }
        await json(route, company)
      },
      'POST /companies/1/registry/refresh': async (route) => {
        refreshes++
        company = { ...company, registry: REGISTRY }
        await json(route, company)
      },
    })
  })

  test('detail: fill from DBD, save, and the snapshot card shows the registry entry', async ({ page }) => {
    await page.goto('/crm/companies/1')
    await expect(page.getByTestId('company-registry-empty')).toContainText('Save a valid Tax ID')
    // No tax/registry details yet: they're folded under More details.
    const toggle = page.getByTestId('more-details-toggle')
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(page.getByLabel('Tax ID')).toBeHidden()
    await toggle.click()
    const lookup = page.getByTestId('company-registry-lookup')
    await expect(lookup).toBeDisabled()

    await page.getByLabel('Tax ID').fill('0-1075-44000-10-8')
    await lookup.click()
    const preview = page.getByTestId('company-registry-preview')
    await expect(preview).toContainText('PTT PUBLIC COMPANY LIMITED')
    // The typed name is a brand: not offered. Empty legal name/address are ticked.
    await expect(page.getByTestId('company-registry-fill-name')).toHaveCount(0)
    await expect(page.getByTestId('company-registry-fill-legal_name')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('company-registry-apply').click()
    await expect(page.getByTestId('company-registry-preview')).toHaveCount(0)

    await expect(page.getByLabel('Legal Name')).toHaveValue(REGISTRY.name_th)
    await expect(page.getByLabel('Business Category')).toHaveValue(REGISTRY.objective_th)
    await expect(page.getByLabel('Address')).toHaveValue(REGISTRY.address)
    await expect(page.getByLabel('Company Name')).toHaveValue('PTT')

    await page.getByTestId('company-save').click()
    await expect.poll(() => puts.length).toBe(1)
    expect(puts[0]).toMatchObject({ name: 'PTT', tax_id: PTT, legal_name: REGISTRY.name_th, business_category: REGISTRY.objective_th, address: REGISTRY.address })
    expect(puts[0]).not.toHaveProperty('registry')
    await expect.poll(() => refreshes).toBe(1)

    const card = page.getByTestId('company-registry-card')
    await expect(card).toContainText('PTT PUBLIC COMPANY LIMITED')
    await expect(card).toContainText('ยังดำเนินกิจการอยู่')
    await expect(card).toContainText('Source: DBD')

    await page.getByTestId('company-registry-refresh').click()
    await expect.poll(() => refreshes).toBe(2)
    await expect(page.getByText('Registered details updated', { exact: true })).toBeVisible()
  })

  test('create: fills an empty form from DBD; an unknown tax ID is explained inline', async ({ page }) => {
    await page.goto('/crm/companies/create')
    // Tax ID sits right under Company Name, with Fetch from DBD beside it.
    const name = await page.getByLabel('Company Name').boundingBox()
    const taxId = await page.getByLabel('Tax ID').boundingBox()
    const button = await page.getByTestId('company-registry-lookup').boundingBox()
    expect(taxId!.x).toBeCloseTo(name!.x, 0)
    expect(taxId!.y).toBeGreaterThan(name!.y)
    expect(button!.x).toBeGreaterThan(taxId!.x + taxId!.width)
    expect(Math.abs((button!.y + button!.height / 2) - (taxId!.y + taxId!.height / 2))).toBeLessThan(4)

    await page.getByLabel('Tax ID').fill(UNKNOWN)
    await page.getByTestId('company-registry-lookup').click()
    await expect(page.getByTestId('company-registry-lookup-error')).toContainText('No registered company has this Tax ID')
    await expect(page.getByTestId('company-registry-preview')).toHaveCount(0)

    await page.getByLabel('Tax ID').fill(PTT)
    await expect(page.getByTestId('company-registry-lookup-error')).toHaveCount(0)
    await page.getByTestId('company-registry-lookup').click()
    await expect(page.getByTestId('company-registry-fill-name')).toHaveAttribute('aria-checked', 'true')
    await page.getByTestId('company-registry-apply').click()
    await expect(page.getByTestId('company-registry-preview')).toHaveCount(0)
    await expect(page.getByLabel('Company Name')).toHaveValue(REGISTRY.name_th)
    await expect(page.getByLabel('Legal Name')).toHaveValue(REGISTRY.name_th)
    await expect(page.getByLabel('Business Category')).toHaveValue(REGISTRY.objective_th)
    await expect(page.getByLabel('Address')).toHaveValue(REGISTRY.address)
    await expect(page.getByLabel('Postal Code')).toHaveValue('')
  })
})
