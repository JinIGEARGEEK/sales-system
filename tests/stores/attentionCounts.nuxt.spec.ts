import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { flushPromises } from '@vue/test-utils'

// Same $api mocking approach as tests/stores/deals.nuxt.spec.ts.
const mockApi = { get: vi.fn() }
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

const ok = (rows: unknown[]) => Promise.resolve({ data: { data: rows } })

describe('stores/attentionCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAttentionCountsStore().$reset()
  })

  it('counts each report and sums its money column from the same rows', async () => {
    mockApi.get.mockImplementation((endpoint: string) => {
      switch (endpoint) {
        case '/reports/stalled-deals': return ok([{ value: 1000 }, { value: 2500.5 }])
        case '/reports/outstanding-balance': return ok([{ outstanding_amount: 55500 }, { outstanding_amount: '20000' }])
        case '/reports/quotes-expiring-soon': return ok([])
        case '/reports/contracts-stuck': return ok([{ id: 1 }, { id: 2 }, { id: 3 }])
        default: return Promise.reject(new Error('down'))
      }
    })
    const store = useAttentionCountsStore()
    store.fetchCounts()
    await flushPromises()

    expect(mockApi.get).toHaveBeenCalledTimes(ATTENTION_ITEMS.length)
    expect(store.counts).toEqual({ stalledDeals: 2, outstandingBalance: 2, quotesExpiringSoon: 0, contractsStuck: 3, projectsAtRisk: 0 })
    expect(store.amounts.stalledDeals).toBe(3500.5)
    expect(store.amounts.outstandingBalance).toBe(75500)
    expect(store.amounts.quotesExpiringSoon).toBe(0)
    // No money column, and a failed request: no amount.
    expect(store.amounts.contractsStuck).toBeNull()
    expect(store.amounts.projectsAtRisk).toBeNull()
  })

  it('fetches only once', async () => {
    mockApi.get.mockImplementation(() => ok([]))
    const store = useAttentionCountsStore()
    store.fetchCounts()
    store.fetchCounts()
    await flushPromises()
    expect(mockApi.get).toHaveBeenCalledTimes(ATTENTION_ITEMS.length)
  })
})
