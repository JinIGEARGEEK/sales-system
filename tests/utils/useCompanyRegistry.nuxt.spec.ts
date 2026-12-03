import { describe, it, expect, vi, afterEach } from 'vitest'
import { apiError, makeRegistry } from '../factories'

const emptyForm = { name: '', legal_name: '', business_category: '', province: '', address: '' }

describe('registryFillProposals', () => {
  it('offers name, legal name, business category, province and address on an empty form, all ticked', () => {
    expect(registryFillProposals(makeRegistry(), emptyForm)).toEqual([
      { field: 'name', current: '', proposed: 'บริษัท ปตท. จำกัด (มหาชน)', checked: true },
      { field: 'legal_name', current: '', proposed: 'บริษัท ปตท. จำกัด (มหาชน)', checked: true },
      { field: 'business_category', current: '', proposed: 'การผลิตน้ำมันดิบ', checked: true },
      { field: 'province', current: '', proposed: 'กรุงเทพมหานคร', checked: true },
      { field: 'address', current: '', proposed: '555 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร', checked: true },
    ])
  })

  it('never offers over a typed name, and leaves a differing typed value unticked', () => {
    const proposals = registryFillProposals(makeRegistry(), { name: 'PTT', legal_name: 'ปตท', business_category: 'การผลิตน้ำมันดิบ', province: 'กรุงเทพมหานคร', address: '' })
    expect(proposals.map(p => [p.field, p.checked])).toEqual([['legal_name', false], ['address', true]])
    expect(proposals[0]?.current).toBe('ปตท')
  })

  it('skips fields that already match and blank registry values', () => {
    const snap = makeRegistry({ address: '' })
    expect(registryFillProposals(snap, { name: 'PTT', legal_name: ` ${snap.name_th} `, business_category: 'การผลิตน้ำมันดิบ', province: 'กรุงเทพมหานคร', address: 'x' })).toEqual([])
  })

  it('falls back to the English objective for the business category', () => {
    const proposals = registryFillProposals(makeRegistry({ objective_th: '', objective_en: 'Software publishing' }), emptyForm)
    expect(proposals.find(p => p.field === 'business_category')?.proposed).toBe('Software publishing')
  })
})

describe('useCompanyRegistryError', () => {
  it('words each registry failure', () => {
    const message = useCompanyRegistryError()
    const { $i18n } = useNuxtApp()
    expect(message(apiError(404, { code: 'REGISTRY_NOT_FOUND', message: 'x' }))).toBe($i18n.t('crm.companies.registry.notFound'))
    expect(message(apiError(503, { code: 'REGISTRY_UNAVAILABLE', message: 'x' }))).toBe($i18n.t('crm.companies.registry.unavailable'))
    expect(message(apiError(422, { code: 'VALIDATION_ERROR', fields: { tax_id: ['invalid'] } }))).toBe($i18n.t('crm.companies.registry.invalidTaxId'))
    expect(message(new Error('network'))).toBe($i18n.t('crm.companies.registry.unavailable'))
  })
})

describe('useRegistrySnapshotOnSave', () => {
  afterEach(() => vi.restoreAllMocks())

  const company = (over: Partial<Company> = {}): Company => ({
    id: 7, name: 'PTT', industry: '', size: '', revenue_size: '', website: '', tags: [], notes: '', status: 'active',
    tax_id: '0107544000108', registry: null,
    created_at: new Date(), updated_at: new Date(), last_activity_at: null, ...over,
  })

  it('stores the snapshot only for a saved tax ID that was looked up and isn\'t stored yet', async () => {
    const refresh = vi.spyOn(useCompaniesStore(), 'refreshRegistry').mockResolvedValue(company())
    const { remember, storeIfLookedUp } = useRegistrySnapshotOnSave()

    await storeIfLookedUp(company())
    expect(refresh).not.toHaveBeenCalled()

    remember(makeRegistry())
    await storeIfLookedUp(company({ tax_id: '0105559999996' }))
    await storeIfLookedUp(company({ registry: makeRegistry() }))
    expect(refresh).not.toHaveBeenCalled()

    await storeIfLookedUp(company())
    expect(refresh).toHaveBeenCalledWith(7)
  })

  it('never fails the save when storing the snapshot does', async () => {
    vi.spyOn(useCompaniesStore(), 'refreshRegistry').mockRejectedValue(apiError(503, { code: 'REGISTRY_UNAVAILABLE' }))
    const { remember, storeIfLookedUp } = useRegistrySnapshotOnSave()
    remember(makeRegistry())
    await expect(storeIfLookedUp(company())).resolves.toBeUndefined()
  })
})
