import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse, makeRegistry } from '../factories'

// Swap only useNuxtApp().$api for these spies, keeping the real nuxtApp
// (see tests/stores/deals.nuxt.spec.ts and CLAUDE.md).
const mockApi = {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

const makeCompany = (overrides: Partial<Company> = {}): Company => ({
  id: 1,
  name: 'Acme',
  industry: 'Retail',
  size: '11-50',
  revenue_size: '10-50M',
  website: 'https://acme.co.th',
  tags: ['vip'],
  notes: 'Key account',
  status: 'active',
  created_at: new Date('2026-01-01T00:00:00.000Z'),
  updated_at: new Date('2026-01-02T00:00:00.000Z'),
  last_activity_at: null,
  ...overrides,
})

describe('stores/companies', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useCompaniesStore().$reset()
  })

  it('fullCompanyUpdatePayload carries every PUT field, nulling the optional ones the record lacks', () => {
    expect(fullCompanyUpdatePayload(makeCompany(), { address: '1 Silom Rd' })).toEqual({
      name: 'Acme',
      industry: 'Retail',
      size: '11-50',
      revenue_size: '10-50M',
      website: 'https://acme.co.th',
      tags: ['vip'],
      notes: 'Key account',
      status: 'active',
      legal_name: null,
      address: '1 Silom Rd',
      tax_id: null,
      branch_code: null,
      postal_code: null,
      business_category: null,
      province: null,
    })
  })

  // Omitted custom_fields = kept by the API (FR-CRM-081).
  it('fullCompanyUpdatePayload never carries custom_fields from the record', () => {
    const payload = fullCompanyUpdatePayload(makeCompany({ custom_fields: { region: 'North' } }), { name: 'Acme Co' })
    expect(payload).not.toHaveProperty('custom_fields')
  })

  it('update PUTs /companies/:id and replaces the item in place with dates parsed', async () => {
    const store = useCompaniesStore()
    store.items = [makeCompany({ id: 1 })]
    const payload = fullCompanyUpdatePayload(makeCompany({ id: 1 }), { name: 'Acme Co' })
    mockApi.put.mockResolvedValueOnce(apiResponse({
      ...makeCompany({ id: 1, name: 'Acme Co' }),
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-03T00:00:00.000Z',
    }))

    await store.update(1, payload)

    expect(mockApi.put).toHaveBeenCalledWith('/companies/1', payload)
    expect(store.items[0]?.name).toBe('Acme Co')
    expect(store.items[0]?.updated_at).toBeInstanceOf(Date)
  })

  it('registryLookup GETs the lookup without the 404 redirect', async () => {
    const store = useCompaniesStore()
    mockApi.get.mockResolvedValueOnce(apiResponse(makeRegistry()))

    await expect(store.registryLookup('0107544000108')).resolves.toMatchObject({ juristic_id: '0107544000108' })
    expect(mockApi.get).toHaveBeenCalledWith('/companies/registry-lookup', { params: { tax_id: '0107544000108' }, skipErrorRedirect: true })
  })

  // Patched in place, so the detail page's watch(company) doesn't rehydrate
  // the form over unsaved edits.
  it('refreshRegistry POSTs and patches only the registry onto the loaded record', async () => {
    const store = useCompaniesStore()
    store.items = [makeCompany({ id: 1, tax_id: '0107544000108' })]
    const loaded = store.items[0]
    mockApi.post.mockResolvedValueOnce(apiResponse({
      ...makeCompany({ id: 1, name: 'Server name', tax_id: '0107544000108', registry: makeRegistry() }),
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-12-03T00:00:00.000Z',
    }))

    const updated = await store.refreshRegistry(1)

    expect(mockApi.post).toHaveBeenCalledWith('/companies/1/registry/refresh')
    expect(updated.registry?.juristic_id).toBe('0107544000108')
    expect(store.items[0]).toBe(loaded)
    expect(store.items[0]?.registry?.name_en).toBe('PTT PUBLIC COMPANY LIMITED')
    expect(store.items[0]?.name).toBe('Acme')
    expect(store.items[0]?.updated_at).toEqual(new Date('2026-12-03T00:00:00.000Z'))
  })
})
