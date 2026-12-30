// Ad campaigns (2026-12-05): the ads Marketing runs on Facebook/Google/etc.,
// each with its monthly spend, so the Ad performance report can set spend
// against the leads, won deals and revenue they brought in. The CRM never
// runs ads or calls the ad platforms: spend is typed in or imported from the
// platform's CSV export. Read: every Sales role (the Ad campaign picker on
// Potential Customer/Lead/Deal forms); write: AD_CAMPAIGN_ROLES.
//
// GET /ad-campaigns is one unpaginated (small) list. `items` holds the last
// list fetched; `allLoaded` says whether that was the whole list (no
// filters), which is what the pickers need (ensureLoaded).

export interface AdCampaignListParams {
  platform?: AdPlatform
  status?: AdCampaignStatus
  search?: string
}

export interface AdPerformanceParams {
  date_from?: string
  date_to?: string
  platform?: AdPlatform
}

// Dates stay strings (start_date/end_date are date-only): nothing to parse.
const asIs = (campaign: AdCampaign) => campaign

const upsert = (items: AdCampaign[], campaign: AdCampaign) => {
  const index = items.findIndex(c => c.id === campaign.id)
  if (index === -1) return [...items, campaign]
  const next = [...items]
  next[index] = campaign
  return next
}

const hasFilters = (params: AdCampaignListParams) => Object.values(params).some(value => value !== undefined && value !== '')

export const useAdCampaignsStore = defineStore('adCampaigns', {
  state: () => ({
    items: [] as AdCampaign[],
    allLoaded: false,
  }),
  getters: {
    nameById: state => (id: number | null | undefined) => state.items.find(c => c.id === id)?.name ?? '',
    // Every campaign, for a filter or for showing a record's current one.
    options: (state): Select[] => state.items.map(c => ({ label: c.name, value: c.id })),
    // What a record form offers for a new pick: campaigns still running.
    activeOptions: (state): Select[] => state.items.filter(c => c.status === 'active').map(c => ({ label: c.name, value: c.id })),
  },
  actions: {
    // skipErrorRedirect: the pickers call this from record pages a role
    // without access (Operation on a direct link) may open; a 403 there
    // just means no picker data, not a trip back home.
    async fetchAll (params: AdCampaignListParams = {}, options: { skipErrorRedirect?: boolean } = {}): Promise<AdCampaign[]> {
      const { $api } = useNuxtApp()
      const query = Object.fromEntries(Object.entries(params).filter(([, value]) => value !== undefined && value !== ''))
      const response = await $api.get<ApiResponse<AdCampaign[]>>('/ad-campaigns', { params: query, ...options })
      this.items = response.data.data
      this.allLoaded = !hasFilters(params)
      return this.items
    },
    // The whole list for a picker, fetched once.
    async ensureLoaded (): Promise<AdCampaign[]> {
      if (this.allLoaded) return this.items
      return this.fetchAll({}, { skipErrorRedirect: true })
    },
    // GET /ad-campaigns/:id: the campaign plus its `spend` months.
    ...createFetchOneAction<AdCampaign>('/ad-campaigns', asIs),
    async create (payload: AdCampaignPayload): Promise<AdCampaign> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<AdCampaign>>('/ad-campaigns', payload)
      const created = response.data.data
      this.items = [created, ...this.items]
      return created
    },
    // PUT: a full update of every AdCampaignPayload field.
    async update (id: number, payload: AdCampaignPayload): Promise<AdCampaign> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<AdCampaign>>(`/ad-campaigns/${id}`, payload)
      const updated = response.data.data
      this.items = upsert(this.items, updated)
      return updated
    },
    // Soft delete; records that point at it keep their ad_campaign_id.
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/ad-campaigns/${id}`)
      this.items = this.items.filter(c => c.id !== id)
    },
    // Sets (upserts) one month's spend; answers the campaign with `spend`.
    // `delivery` is what the platform reports for the month (impressions,
    // reach, clicks): one left out is kept, null clears it.
    async setSpend (id: number, month: string, amount: number, delivery: AdDelivery = {}): Promise<AdCampaign> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<AdCampaign>>(`/ad-campaigns/${id}/spend`, { month, amount: roundSatang(amount), ...delivery })
      const updated = response.data.data
      this.items = upsert(this.items, updated)
      return updated
    },
    async removeSpend (id: number, month: string): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/ad-campaigns/${id}/spend/${month}`)
      const campaign = this.items.find(c => c.id === id)
      if (!campaign) return
      const removed = campaign.spend?.find(s => s.month === month)
      this.items = upsert(this.items, {
        ...campaign,
        spend: campaign.spend?.filter(s => s.month !== month),
        total_spend: removed ? roundSatang(campaign.total_spend - removed.amount) : campaign.total_spend,
      })
    },
    // Each (campaign, month) sum replaces that month, so re-importing the
    // same export is harmless. Totals on `items` are stale afterwards: the
    // caller refetches.
    async importSpend (rows: AdSpendImportRow[]): Promise<AdSpendImportResult> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<AdSpendImportResult>>('/ad-campaigns/spend/import', { rows })
      return response.data.data
    },
    async fetchPerformance (params: AdPerformanceParams = {}): Promise<AdPerformanceReport> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<AdPerformanceReport>>('/reports/ad-performance', { params })
      return response.data.data
    },
    // Totals per calendar month, oldest first, this month included.
    async fetchPerformanceMonthly (params: { months?: number, platform?: AdPlatform } = {}): Promise<AdPerformanceMonth[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<AdPerformanceMonth[]>>('/reports/ad-performance/monthly', { params })
      return response.data.data
    },
  },
})
