import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Spies on the real app's $api (CLAUDE.md's testing note), so the store's
// requests and its local state updates are checked without a backend.
const makeCampaign = (overrides: Partial<AdCampaign> = {}): AdCampaign => ({
  id: 1,
  name: 'Facebook lead ads',
  platform: 'facebook',
  utm_campaign: 'dec_leadgen',
  start_date: '2026-12-01',
  end_date: null,
  budget: 50000,
  status: 'active',
  notes: '',
  total_spend: 0,
  created_at: '2026-12-01T00:00:00Z',
  ...overrides,
})

const ok = <T>(data: T) => ({ data: { data } }) as never

describe('adCampaigns store', () => {
  beforeEach(() => {
    useAdCampaignsStore().$reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetchAll sends only the set filters and marks the full list loaded only without filters', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue(ok([makeCampaign()]))
    const store = useAdCampaignsStore()

    await store.fetchAll({ platform: 'google', search: '' })
    expect(get).toHaveBeenCalledWith('/ad-campaigns', { params: { platform: 'google' } })
    expect(store.allLoaded).toBe(false)

    await store.fetchAll()
    expect(store.allLoaded).toBe(true)
    expect(store.items).toHaveLength(1)
  })

  it('ensureLoaded fetches the whole list once, without the error redirect', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue(ok([makeCampaign()]))
    const store = useAdCampaignsStore()

    await store.ensureLoaded()
    await store.ensureLoaded()

    expect(get).toHaveBeenCalledTimes(1)
    expect(get).toHaveBeenCalledWith('/ad-campaigns', { params: {}, skipErrorRedirect: true })
  })

  it('offers only active campaigns as new picks, every campaign as options', () => {
    const store = useAdCampaignsStore()
    store.items = [makeCampaign({ id: 1, name: 'Running' }), makeCampaign({ id: 2, name: 'Old', status: 'ended' })]

    expect(store.activeOptions).toEqual([{ label: 'Running', value: 1 }])
    expect(store.options).toEqual([{ label: 'Running', value: 1 }, { label: 'Old', value: 2 }])
    expect(store.nameById(2)).toBe('Old')
  })

  it('create, update and remove keep items in step', async () => {
    const api = useNuxtApp().$api
    const store = useAdCampaignsStore()
    vi.spyOn(api, 'post').mockResolvedValue(ok(makeCampaign({ id: 5 })))
    vi.spyOn(api, 'put').mockResolvedValue(ok(makeCampaign({ id: 5, name: 'Renamed' })))
    const del = vi.spyOn(api, 'delete').mockResolvedValue({ data: '' } as never)
    const payload: AdCampaignPayload = { name: 'X', platform: 'facebook', utm_campaign: '', start_date: null, end_date: null, budget: null, status: 'active', notes: '' }

    await store.create(payload)
    expect(store.items.map(c => c.id)).toEqual([5])
    await store.update(5, payload)
    expect(store.items[0]!.name).toBe('Renamed')
    await store.remove(5)
    expect(del).toHaveBeenCalledWith('/ad-campaigns/5')
    expect(store.items).toEqual([])
  })

  it('setSpend sends the month and satang-rounded amount and stores the returned campaign', async () => {
    const store = useAdCampaignsStore()
    store.items = [makeCampaign()]
    const updated = makeCampaign({ total_spend: 1234.57, spend: [{ id: 9, ad_campaign_id: 1, month: '2026-12', amount: 1234.57 }] })
    const put = vi.spyOn(useNuxtApp().$api, 'put').mockResolvedValue(ok(updated))

    await store.setSpend(1, '2026-12', 1234.5678)

    expect(put).toHaveBeenCalledWith('/ad-campaigns/1/spend', { month: '2026-12', amount: 1234.57 })
    expect(store.items[0]!.total_spend).toBe(1234.57)
  })

  it('removeSpend drops the month and takes it off the total', async () => {
    const store = useAdCampaignsStore()
    store.items = [makeCampaign({
      total_spend: 3000,
      spend: [{ id: 1, ad_campaign_id: 1, month: '2026-12', amount: 1000 }, { id: 2, ad_campaign_id: 1, month: '2026-11', amount: 2000 }],
    })]
    const del = vi.spyOn(useNuxtApp().$api, 'delete').mockResolvedValue({ data: '' } as never)

    await store.removeSpend(1, '2026-11')

    expect(del).toHaveBeenCalledWith('/ad-campaigns/1/spend/2026-11')
    expect(store.items[0]!.spend!.map(s => s.month)).toEqual(['2026-12'])
    expect(store.items[0]!.total_spend).toBe(1000)
  })

  it('importSpend posts the rows and returns the result', async () => {
    const result: AdSpendImportResult = { months_updated: 1, rows_used: 2, skipped: [{ row: 3, reason: 'unknown_campaign' }] }
    const post = vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue(ok(result))
    const rows = [{ campaign: 'dec_leadgen', date: '2026-12-01', amount: 100 }]

    await expect(useAdCampaignsStore().importSpend(rows)).resolves.toEqual(result)
    expect(post).toHaveBeenCalledWith('/ad-campaigns/spend/import', { rows })
  })

  it('fetchPerformance reads the report with its filters', async () => {
    const report: AdPerformanceReport = {
      rows: [],
      totals: { spend: 0, leads: 0, qualified_leads: 0, deals: 0, won_deals: 0, won_value: 0, cost_per_lead: null, cost_per_won_deal: null, roas: null, impressions: null, reach: null, clicks: null, ctr: null, cpc: null, cpm: null, frequency: null },
    }
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue(ok(report))

    await expect(useAdCampaignsStore().fetchPerformance({ date_from: '2026-11-01', platform: 'google' })).resolves.toEqual(report)
    expect(get).toHaveBeenCalledWith('/reports/ad-performance', { params: { date_from: '2026-11-01', platform: 'google' } })
  })
})
