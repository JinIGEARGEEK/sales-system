import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse } from '../factories'

const mockApi = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

describe('stores/marketingSales', () => {
  beforeEach(() => vi.clearAllMocks())

  it('pages the content to share and the sender\'s ideas for a list', async () => {
    mockApi.get.mockResolvedValue(apiResponse([{ key: 'card-1' }], { total: 11, total_page: 2 }))
    const store = useMarketingSalesStore()
    expect(await store.fetchShared({ card_id: 1, page: 1, per_page: 10 })).toEqual({ items: [{ key: 'card-1' }], total: 11, totalPage: 2 })
    expect(mockApi.get).toHaveBeenCalledWith('/marketing/shared-content', { params: { card_id: 1, page: 1, per_page: 10 } })
    await store.fetchMyIdeas({ page: 2, per_page: 10 })
    expect(mockApi.get).toHaveBeenLastCalledWith('/marketing/idea-requests', { params: { page: 2, per_page: 10 } })
  })

  it('a dashboard section or a picker never redirects the page on a refusal', async () => {
    mockApi.get.mockResolvedValue(apiResponse([]))
    const store = useMarketingSalesStore()
    await store.fetchPostOptions({ include: 4 })
    await store.fetchHandover(30)
    await store.fetchContentLeads(90)
    expect(mockApi.get.mock.calls.map(([path, config]) => [path, config.params, config.skipErrorRedirect])).toEqual([
      ['/marketing/post-options', { include: 4 }, true],
      ['/marketing/handover', { days: 30 }, true],
      ['/marketing/content-leads', { days: 90 }, true],
    ])
  })
})
