import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { makeDeal, apiResponse } from '../factories'

// stores/deals.ts calls useNuxtApp().$api directly (no useFetchApi/useMutateApi
// wrapper) — mock the auto-imported useNuxtApp composable so every $api.get/
// post/put/patch/delete call in the store resolves against these spies
// instead of hitting a real backend. mockNuxtImport patches the same
// auto-import the store itself resolves to, not just this test file's own
// reference to it — and Nuxt's own internals too (useRouter() reads
// useNuxtApp().$router while @nuxt/test-utils boots the app), so the mock
// wraps the real nuxtApp and swaps out only `$api`.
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

describe('stores/deals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useDealsStore().$reset()
  })

  it('fetchAll loads deals from GET /deals and populates items/total/page', async () => {
    const deal = makeDeal({ id: 1 })
    mockApi.get.mockResolvedValueOnce(apiResponse([deal], { total: 1, page: 1 }))

    const store = useDealsStore()
    const result = await store.fetchAll()

    expect(mockApi.get).toHaveBeenCalledWith('/deals', { params: { per_page: 200 } })
    expect(result).toHaveLength(1)
    expect(store.items[0]?.id).toBe(1)
    expect(store.total).toBe(1)
    expect(store.page).toBe(1)
  })

  it('fetchAll keeps a loaded value_quote_number the list response leaves out, for the same quote only', async () => {
    const store = useDealsStore()
    store.items = [
      makeDeal({ id: 1, value_quote_id: 12, value_quote_number: 'Q-012' }),
      makeDeal({ id: 2, value_quote_id: 20, value_quote_number: 'Q-020' }),
    ]
    mockApi.get.mockResolvedValueOnce(apiResponse([makeDeal({ id: 1, value_quote_id: 12 }), makeDeal({ id: 2, value_quote_id: 21 })]))

    await store.fetchAll()

    expect(store.items.map(d => d.value_quote_number)).toEqual(['Q-012', undefined])
  })

  it('lacksValueQuoteNumber flags only a quote-synced row without its number', () => {
    expect(lacksValueQuoteNumber(makeDeal({ value_quote_id: 12 }))).toBe(true)
    expect(lacksValueQuoteNumber(makeDeal({ value_quote_id: 12, value_quote_number: null }))).toBe(false)
    expect(lacksValueQuoteNumber(makeDeal({ value_quote_id: null }))).toBe(false)
  })

  it('fetchAll keeps a deal loaded by fetchOne that the newest-200 list leaves out', async () => {
    const store = useDealsStore()
    mockApi.get.mockResolvedValueOnce(apiResponse(makeDeal({ id: 900 })))
    await store.fetchOne(900)
    mockApi.get.mockResolvedValueOnce(apiResponse([makeDeal({ id: 1 }), makeDeal({ id: 2 })]))

    await store.fetchAll()

    expect(store.items.map(d => d.id).sort((a, b) => a - b)).toEqual([1, 2, 900])
  })

  it('fetchAll parses date fields on every returned deal', async () => {
    const deal = makeDeal({ expected_close_date: '2026-03-01T00:00:00.000Z' as unknown as Date })
    mockApi.get.mockResolvedValueOnce(apiResponse([deal]))

    const store = useDealsStore()
    await store.fetchAll()

    expect(store.items[0]?.created_at).toBeInstanceOf(Date)
    expect(store.items[0]?.expected_close_date).toBeInstanceOf(Date)
  })

  it('add posts the new deal to POST /deals and pushes the created record into items', async () => {
    const created = makeDeal({ id: 2, title: 'New Deal' })
    mockApi.post.mockResolvedValueOnce(apiResponse(created))

    const store = useDealsStore()
    const payload = { title: 'New Deal', value: 100 } as Omit<Deal, 'id'>
    const result = await store.add(payload)

    expect(mockApi.post).toHaveBeenCalledWith('/deals', payload)
    expect(result.id).toBe(2)
    expect(store.items).toContainEqual(result)
  })

  it('update PUTs changes to /deals/:id and replaces the matching item in place', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1, title: 'Old title' })]
    const updated = makeDeal({ id: 1, title: 'New title' })
    mockApi.put.mockResolvedValueOnce(apiResponse(updated))

    const result = await store.update(1, fullDealUpdatePayload(makeDeal({ id: 1 }), { title: 'New title' }))

    expect(mockApi.put).toHaveBeenCalledWith('/deals/1', expect.objectContaining({ title: 'New title' }))
    expect(result.title).toBe('New title')
    expect(store.items).toHaveLength(1)
    expect(store.items[0]?.title).toBe('New title')
  })

  it('update leaves items untouched when the deal being updated is not already loaded', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1 })]
    const updated = makeDeal({ id: 99, title: 'Untracked' })
    mockApi.put.mockResolvedValueOnce(apiResponse(updated))

    await store.update(99, fullDealUpdatePayload(makeDeal({ id: 99 }), { title: 'Untracked' }))

    expect(store.items).toHaveLength(1)
    expect(store.items[0]?.id).toBe(1)
  })

  it('fullDealUpdatePayload carries every PUT field from the record, with changes swapped in', () => {
    const deal = makeDeal({ id: 7, title: 'ERP', value: 500, probability: 40, business_unit_item: 'x' })
    expect(fullDealUpdatePayload(deal, { value: 900 })).toEqual({
      company_id: 1,
      contact_id: 1,
      title: 'ERP',
      value: 900,
      stage: 'Lead',
      status: 'open',
      probability: 40,
      lost_reason: null,
      forecast_category: null,
      expected_close_date: null,
      assigned_to: null,
      channel: 'Referral',
      business_unit: null,
      business_unit_item: 'x',
    })
  })

  // FR-CRM-081: the API keeps every stored custom value when custom_fields is
  // omitted, so a payload built from the record (Kanban drag, one-field edit)
  // must never carry them — resending a stale copy could overwrite a
  // concurrent edit, and an empty object would trip required fields.
  it('fullDealUpdatePayload leaves custom_fields out unless a form passes them', async () => {
    const deal = makeDeal({ id: 7, custom_fields: { budget_code: 'BC-1', seats: 3 } })
    expect(fullDealUpdatePayload(deal, { title: 'Renamed' })).not.toHaveProperty('custom_fields')
    expect(fullDealUpdatePayload(deal, { custom_fields: { seats: null } }).custom_fields).toEqual({ seats: null })

    const store = useDealsStore()
    store.items = [deal]
    mockApi.put.mockResolvedValueOnce(apiResponse({ ...deal, title: 'Renamed' }))
    await store.update(7, fullDealUpdatePayload(deal, { title: 'Renamed' }))
    expect(mockApi.put.mock.calls[0]?.[1]).not.toHaveProperty('custom_fields')
    expect(store.items[0]?.custom_fields).toEqual({ budget_code: 'BC-1', seats: 3 })
  })

  it('updateStage PATCHes /deals/:id/stage with the new stage and replaces the item in place', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1, stage: 'Lead' })]
    const updated = makeDeal({ id: 1, stage: 'Qualified' })
    mockApi.patch.mockResolvedValueOnce(apiResponse(updated))

    const result = await store.updateStage(1, 'Qualified')

    expect(mockApi.patch).toHaveBeenCalledWith('/deals/1/stage', { stage: 'Qualified' })
    expect(result.stage).toBe('Qualified')
    expect(store.items[0]?.stage).toBe('Qualified')
  })

  it('remove deletes the deal via DELETE /deals/:id and drops it from items', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1 }), makeDeal({ id: 2 })]
    mockApi.delete.mockResolvedValueOnce({})

    await store.remove(1)

    expect(mockApi.delete).toHaveBeenCalledWith('/deals/1')
    expect(store.items.map(d => d.id)).toEqual([2])
  })

  it('bulkArchive drops only the archived ids and returns the skipped ones (200 body)', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1 }), makeDeal({ id: 2 }), makeDeal({ id: 3 })]
    mockApi.patch.mockResolvedValueOnce({ data: { data: { archived: [1, 3], skipped: [{ id: 2, reason: 'won_deal_with_money' }] } } })

    const result = await store.bulkArchive([1, 2, 3])

    expect(mockApi.patch).toHaveBeenCalledWith('/deals/bulk-archive', { ids: [1, 2, 3] })
    expect(result).toEqual({ archived: [1, 3], skipped: [{ id: 2, reason: 'won_deal_with_money' }] })
    expect(store.items.map(d => d.id)).toEqual([2])
  })

  it('bulkArchive treats a 204 (no body) as every id archived', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1 }), makeDeal({ id: 2 })]
    mockApi.patch.mockResolvedValueOnce({ data: '' })

    const result = await store.bulkArchive([1, 2])

    expect(result).toEqual({ archived: [1, 2], skipped: [] })
    expect(store.items).toEqual([])
  })

  it('update, updateStage and remove pass a manager\'s override reason as ?reason=', async () => {
    const store = useDealsStore()
    const deal = makeDeal({ id: 1, status: 'won' })
    store.items = [deal]
    mockApi.put.mockResolvedValueOnce(apiResponse(makeDeal({ id: 1, status: 'open' })))
    mockApi.patch.mockResolvedValueOnce(apiResponse(makeDeal({ id: 1, stage: 'Lost', status: 'lost' })))
    mockApi.delete.mockResolvedValueOnce({})

    await store.update(1, fullDealUpdatePayload(deal, { stage: 'Negotiation', status: 'open' }), 'Wrong stage')
    await store.updateStage(1, 'Lost', undefined, 'price', 'Customer pulled out')
    await store.remove(1, 'Duplicate')

    expect(mockApi.put).toHaveBeenCalledWith('/deals/1', expect.objectContaining({ stage: 'Negotiation' }), { params: { reason: 'Wrong stage' } })
    expect(mockApi.patch).toHaveBeenCalledWith('/deals/1/stage', { stage: 'Lost', lost_reason: 'price' }, { params: { reason: 'Customer pulled out' } })
    expect(mockApi.delete).toHaveBeenCalledWith('/deals/1', { params: { reason: 'Duplicate' } })
  })

  it('receiveConverted parses dates and pushes a Deal from lead conversion into items without an API call', () => {
    const store = useDealsStore()
    const converted = makeDeal({ id: 3, expected_close_date: '2026-05-01T00:00:00.000Z' as unknown as Date })

    const result = store.receiveConverted(converted)

    expect(mockApi.post).not.toHaveBeenCalled()
    expect(result.expected_close_date).toBeInstanceOf(Date)
    expect(store.items.map(d => d.id)).toContain(3)
  })
})
