import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('stores/marketingResults saveEach', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useMarketingResultsStore().$reset()
  })

  it('writes in order and reads the counts again once', async () => {
    const store = useMarketingResultsStore()
    store.work = {} as MarketingWork
    const load = vi.spyOn(store, 'loadWork').mockResolvedValue()
    const order: number[] = []
    const result = await store.saveEach([1, 2, 3], async (item) => {
      order.push(item)
      store.refreshWork()
      store.numbersSaved()
    })
    expect(result).toEqual({ done: 3, error: null })
    expect(order).toEqual([1, 2, 3])
    expect(load).toHaveBeenCalledTimes(1)
    expect(store.changes).toBe(1)
  })

  it('stops at the first failure and says how far it got', async () => {
    const store = useMarketingResultsStore()
    const write = vi.fn(async (item: number) => {
      if (item === 2) throw new Error('no')
    })
    const { done, error } = await store.saveEach([1, 2, 3], write)
    expect(done).toBe(1)
    expect(error).toBeInstanceOf(Error)
    expect(write).toHaveBeenCalledTimes(2)
    // The next single write counts as usual.
    store.numbersSaved()
    expect(store.changes).toBe(1)
  })
})
