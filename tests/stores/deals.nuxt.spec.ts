import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { makeDeal, apiResponse } from '../factories'

// stores/deals.ts calls useNuxtApp().$api directly (no useFetchApi/useMutateApi
// wrapper): mock the auto-imported useNuxtApp composable so every $api.get/
// post/put/patch/delete call in the store resolves against these spies
// instead of hitting a real backend. mockNuxtImport patches the same
// auto-import the store itself resolves to, not just this test file's own
// reference to it; and Nuxt's own internals too (useRouter() reads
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

// A full PUT body built from a record (update() is the full-record PUT; the
// app's one-field edits use patch()).
const putPayload = (deal: Deal, changes: Partial<DealUpdatePayload> = {}): DealUpdatePayload => ({
  company_id: deal.company_id,
  contact_id: deal.contact_id,
  title: deal.title,
  value: deal.value,
  stage: deal.stage,
  status: deal.status,
  probability: deal.probability,
  lost_reason: deal.lost_reason,
  forecast_category: deal.forecast_category,
  expected_close_date: deal.expected_close_date,
  assigned_to: deal.assigned_to,
  channel: deal.channel,
  business_unit: deal.business_unit,
  business_unit_item: deal.business_unit_item,
  ...changes,
})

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

    const result = await store.update(1, putPayload(makeDeal({ id: 1 }), { title: 'New title' }))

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

    await store.update(99, putPayload(makeDeal({ id: 99 }), { title: 'Untracked' }))

    expect(store.items).toHaveLength(1)
    expect(store.items[0]?.id).toBe(1)
  })

  it('patch PATCHes only the given keys to /deals/:id and replaces the item in place', async () => {
    const store = useDealsStore()
    const deal = makeDeal({ id: 7, title: 'ERP', custom_fields: { seats: 3 } })
    store.items = [deal]
    const closeDate = new Date(2027, 0, 15, 12)
    mockApi.patch.mockResolvedValueOnce(apiResponse({ ...deal, expected_close_date: closeDate.toISOString() }))

    const result = await store.patch(7, { expected_close_date: closeDate })

    expect(mockApi.patch).toHaveBeenCalledWith('/deals/7', { expected_close_date: closeDate })
    expect(result.expected_close_date).toBeInstanceOf(Date)
    expect(store.items[0]?.expected_close_date?.getTime()).toBe(closeDate.getTime())
    expect(store.items[0]?.title).toBe('ERP')
    expect(store.items[0]?.custom_fields).toEqual({ seats: 3 })
  })

  it('patch passes an explicit null through (clears a nullable field) and a manager\'s ?reason=', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1, status: 'won' })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(makeDeal({ id: 1, stage: 'Negotiation', status: 'open', assigned_to: null })))

    await store.patch(1, { stage: 'Negotiation', status: 'open', assigned_to: null }, 'Wrong stage')

    expect(mockApi.patch).toHaveBeenCalledWith('/deals/1', { stage: 'Negotiation', status: 'open', assigned_to: null }, { params: { reason: 'Wrong stage' } })
    expect(store.items[0]?.status).toBe('open')
  })

  it('patch leaves items untouched when the deal is not loaded', async () => {
    const store = useDealsStore()
    store.items = [makeDeal({ id: 1 })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(makeDeal({ id: 99, title: 'Untracked' })))

    await store.patch(99, { title: 'Untracked' })

    expect(store.items.map(d => d.id)).toEqual([1])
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

    await store.update(1, putPayload(deal, { stage: 'Negotiation', status: 'open' }), 'Wrong stage')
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
