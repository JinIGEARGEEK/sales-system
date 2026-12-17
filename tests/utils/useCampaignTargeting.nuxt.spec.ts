import { describe, it, expect, vi } from 'vitest'

describe('fetchUpTo', () => {
  const page = (n: number, size = CAMPAIGN_PAGE_SIZE) => Array.from({ length: size }, (_, i) => `r${n}-${i}`)

  it('stops after one short page', async () => {
    const fetchPage = vi.fn().mockResolvedValue({ items: ['a', 'b'], total: 2 })
    const result = await fetchUpTo(fetchPage, 500)
    expect(result).toEqual({ items: ['a', 'b'], total: 2 })
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(fetchPage).toHaveBeenCalledWith(1, CAMPAIGN_PAGE_SIZE)
  })

  it('keeps paging until the limit and trims to it, reporting the full match count', async () => {
    const fetchPage = vi.fn(async (n: number) => ({ items: page(n), total: 1000 }))
    const result = await fetchUpTo(fetchPage, 250)
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(result.items).toHaveLength(250)
    expect(result.total).toBe(1000)
  })

  it('stops once everything reported by total is loaded', async () => {
    const fetchPage = vi.fn(async (n: number) => ({ items: page(n), total: CAMPAIGN_PAGE_SIZE }))
    const result = await fetchUpTo(fetchPage, 1000)
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(result.items).toHaveLength(CAMPAIGN_PAGE_SIZE)
  })

  it('falls back to the loaded count when the API sends no total', async () => {
    const result = await fetchUpTo(async () => ({ items: ['x'] }), 10)
    expect(result.total).toBe(1)
  })
})

describe('campaignFilterTypes', () => {
  it('lists the offered types, then any retired type an existing campaign still has, once', () => {
    const types = campaignFilterTypes([{ type: 'new_channel' }, { type: 'upsell' }, { type: 'new_channel' }])
    expect(types.slice(0, CAMPAIGN_TYPES.length)).toEqual(CAMPAIGN_TYPES)
    expect(types.slice(CAMPAIGN_TYPES.length)).toEqual(['new_channel'])
  })

  it('adds nothing when every campaign uses an offered type', () => {
    expect(campaignFilterTypes([{ type: 'win_back' }])).toEqual(CAMPAIGN_TYPES)
  })
})

describe('CAMPAIGN_DEFAULT_TYPE', () => {
  it('only suggests offered types', () => {
    for (const type of Object.values(CAMPAIGN_DEFAULT_TYPE)) expect(CAMPAIGN_TYPES).toContain(type)
  })
})
