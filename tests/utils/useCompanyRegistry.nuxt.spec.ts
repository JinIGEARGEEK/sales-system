import { describe, it, expect } from 'vitest'
import { apiError, makeRegistry } from '../factories'

const emptyForm = { name: '', legal_name: '', address: '' }

describe('registryFillProposals', () => {
  it('offers name, legal name and address on an empty form, all ticked', () => {
    expect(registryFillProposals(makeRegistry(), emptyForm)).toEqual([
      { field: 'name', current: '', proposed: 'บริษัท ปตท. จำกัด (มหาชน)', checked: true },
      { field: 'legal_name', current: '', proposed: 'บริษัท ปตท. จำกัด (มหาชน)', checked: true },
      { field: 'address', current: '', proposed: '555 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร', checked: true },
    ])
  })

  it('never offers over a typed name, and leaves a differing typed value unticked', () => {
    const proposals = registryFillProposals(makeRegistry(), { name: 'PTT', legal_name: 'ปตท', address: '' })
    expect(proposals.map(p => [p.field, p.checked])).toEqual([['legal_name', false], ['address', true]])
    expect(proposals[0]?.current).toBe('ปตท')
  })

  it('skips fields that already match and blank registry values', () => {
    const snap = makeRegistry({ address: '' })
    expect(registryFillProposals(snap, { name: 'PTT', legal_name: ` ${snap.name_th} `, address: 'x' })).toEqual([])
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
