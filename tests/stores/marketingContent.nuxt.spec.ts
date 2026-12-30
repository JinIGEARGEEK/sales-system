import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse, makeContentCard, makeContentPost } from '../factories'

const mockApi = { get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

describe('stores/marketingContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useMarketingContentStore().$reset()
  })

  it('fetchAll follows every page and leaves items alone', async () => {
    mockApi.get
      .mockResolvedValueOnce(apiResponse([makeContentCard({ id: 1, due_date: '2026-12-20T00:00:00Z' })], { page: 1, total_page: 2 }))
      .mockResolvedValueOnce(apiResponse([makeContentCard({ id: 2 })], { page: 2, total_page: 2 }))
    const store = useMarketingContentStore()
    const cards = await store.fetchAll({ stage: 'idea' })
    expect(mockApi.get).toHaveBeenLastCalledWith('/marketing/contents', { params: { stage: 'idea', page: 2, per_page: 500 } })
    expect(cards.map(card => [card.id, card.due_date])).toEqual([[1, '2026-12-20'], [2, null]])
    expect(store.items).toEqual([])
  })

  it('patch sends only the changes and puts the answer in place', async () => {
    const store = useMarketingContentStore()
    store.items = [makeContentCard({ id: 1 }), makeContentCard({ id: 2 })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(makeContentCard({ id: 2, stage: 'script' })))
    await store.patch(2, { stage: 'script' })
    expect(mockApi.patch).toHaveBeenCalledWith('/marketing/contents/2', { stage: 'script' })
    expect(store.items.map(card => card.stage)).toEqual(['idea', 'script'])
  })

  it('a post marked posted updates its whole card', async () => {
    const store = useMarketingContentStore()
    store.items = [makeContentCard({ stage: 'scheduled', posts: [makeContentPost()] })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(makeContentCard({ stage: 'posted', posts: [makeContentPost({ status: 'posted' })] })))
    await store.patchPost(1, { status: 'posted' })
    expect(mockApi.patch).toHaveBeenCalledWith('/marketing/posts/1', { status: 'posted' })
    expect(store.items[0]!.stage).toBe('posted')
  })

  it('results saved on a card update it and tell the open overview to reload', async () => {
    const store = useMarketingContentStore()
    const before = useMarketingResultsStore().changes
    store.items = [makeContentCard({ stage: 'posted', posts: [makeContentPost({ status: 'posted', results_due: true })] })]
    mockApi.put.mockResolvedValueOnce(apiResponse(makeContentCard({ stage: 'posted', posts: [makeContentPost({ status: 'posted' })] })))
    await store.saveResults(1, { views: 900 })
    expect(mockApi.put).toHaveBeenCalledWith('/marketing/posts/1/results', { views: 900 })
    expect(store.items[0]!.posts[0]!.results_due).toBe(false)
    expect(useMarketingResultsStore().changes).toBe(before + 1)
  })
})
