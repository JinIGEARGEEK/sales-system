import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { apiError, makeRegistry } from '../factories'
import CompanyRegistryLookup from '~/components/Crm/CompanyRegistryLookup.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

// The preview dialog renders in a portal.
const byCy = (cy: string) => document.body.querySelector<HTMLElement>(`[data-cy="${cy}"]`)
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise(resolve => setTimeout(resolve, 0))
}

const PTT = '0107544000108'
const mount = (taxId: string, form = { name: '', legal_name: 'ปตท', business_category: '', province: '', address: '' }) =>
  mountSuspended(CompanyRegistryLookup, { props: { taxId, form } })

describe('CrmCompanyRegistryLookup', () => {
  beforeEach(() => {
    useCompaniesStore().$reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    document.body.innerHTML = ''
  })

  it('stays disabled until the tax ID is a valid 13-digit one', async () => {
    const wrapper = await mount('0107544000109')
    expect((wrapper.find('[data-cy="company-registry-lookup"]').element as HTMLButtonElement).disabled).toBe(true)
    await wrapper.setProps({ taxId: '0-1075-44000-10-8' })
    expect((wrapper.find('[data-cy="company-registry-lookup"]').element as HTMLButtonElement).disabled).toBe(false)
  })

  it('previews the entry and emits only the ticked fields', async () => {
    const lookup = vi.spyOn(useCompaniesStore(), 'registryLookup').mockResolvedValue(makeRegistry())
    const wrapper = await mount(`0-1075-44000-10-8`)

    await wrapper.find('[data-cy="company-registry-lookup"]').trigger('click')
    await flush()

    expect(lookup).toHaveBeenCalledWith(PTT)
    expect(wrapper.emitted('found')?.[0]?.[0]).toMatchObject({ juristic_id: PTT })
    expect(byCy('company-registry-preview')?.textContent).toContain('PTT PUBLIC COMPANY LIMITED')
    // Empty fields are ticked; the typed legal name isn't replaced unless asked.
    expect(byCy('company-registry-fill-name')).not.toBeNull()
    const checked = (field: string) => byCy(`company-registry-fill-${field}`)?.getAttribute('aria-checked')
    expect(checked('name')).toBe('true')
    expect(checked('legal_name')).toBe('false')

    byCy('company-registry-apply')!.click()
    await flush()
    expect(wrapper.emitted('apply')?.[0]?.[0]).toEqual({
      name: 'บริษัท ปตท. จำกัด (มหาชน)',
      business_category: 'การผลิตน้ำมันดิบ',
      province: 'กรุงเทพมหานคร',
      address: '555 ถนนวิภาวดีรังสิต แขวงจตุจักร เขตจตุจักร กรุงเทพมหานคร',
    })
  })

  it('warns when the registry says the company stopped operating', async () => {
    vi.spyOn(useCompaniesStore(), 'registryLookup').mockResolvedValue(makeRegistry({ operating: false, status: 'เลิก' }))
    const wrapper = await mount(PTT)
    await wrapper.find('[data-cy="company-registry-lookup"]').trigger('click')
    await flush()
    expect(byCy('company-registry-not-operating')).not.toBeNull()
  })

  it('explains a not-found answer inline, with no preview', async () => {
    vi.spyOn(useCompaniesStore(), 'registryLookup').mockRejectedValue(apiError(404, { code: 'REGISTRY_NOT_FOUND' }))
    const wrapper = await mount(PTT)
    await wrapper.find('[data-cy="company-registry-lookup"]').trigger('click')
    await flush()
    expect(wrapper.find('[data-cy="company-registry-lookup-error"]').text()).toBe(useNuxtApp().$i18n.t('crm.companies.registry.notFound'))
    expect(byCy('company-registry-preview')).toBeNull()
    expect(wrapper.emitted('found')).toBeUndefined()
  })
})
