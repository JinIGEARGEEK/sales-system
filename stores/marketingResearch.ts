// Marketing research, all typed in by the team: competitors (with their
// follower counts over time), trends and stories, and the hook library (the
// first lines of the team's own posts, ranked, plus saved ones).
const upsert = <T extends { id: number }>(items: T[], item: T): T[] => {
  const index = items.findIndex(existing => existing.id === item.id)
  return index === -1 ? [item, ...items] : items.map(existing => (existing.id === item.id ? item : existing))
}

export const useMarketingResearchStore = defineStore('marketingResearch', {
  state: () => ({
    competitors: [] as MarketingCompetitor[],
    trends: [] as MarketingTrend[],
  }),
  actions: {
    async fetchCompetitors (): Promise<MarketingCompetitor[]> {
      const { $api } = useNuxtApp()
      this.competitors = (await $api.get<ApiResponse<MarketingCompetitor[]>>('/marketing/competitors')).data.data
      return this.competitors
    },
    async addCompetitor (payload: MarketingCompetitorPayload): Promise<MarketingCompetitor> {
      const { $api } = useNuxtApp()
      const created = (await $api.post<ApiResponse<MarketingCompetitor>>('/marketing/competitors', payload)).data.data
      this.competitors = upsert(this.competitors, created)
      return created
    },
    async patchCompetitor (id: number, changes: Partial<MarketingCompetitorPayload>): Promise<MarketingCompetitor> {
      const { $api } = useNuxtApp()
      const updated = (await $api.patch<ApiResponse<MarketingCompetitor>>(`/marketing/competitors/${id}`, changes)).data.data
      this.competitors = upsert(this.competitors, updated)
      return updated
    },
    async removeCompetitor (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/competitors/${id}`)
      this.competitors = this.competitors.filter(competitor => competitor.id !== id)
    },

    async fetchTrends (params: { decision?: TrendDecision, q?: string, spotted_from?: string } = {}): Promise<MarketingTrend[]> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<MarketingTrend[]>>('/marketing/trends', { params: { ...params, per_page: 200 } })).data.data
    },
    async addTrend (payload: MarketingTrendPayload): Promise<MarketingTrend> {
      const { $api } = useNuxtApp()
      const created = (await $api.post<ApiResponse<MarketingTrend>>('/marketing/trends', payload)).data.data
      this.trends = upsert(this.trends, created)
      return created
    },
    async patchTrend (id: number, changes: Partial<MarketingTrendPayload>): Promise<MarketingTrend> {
      const { $api } = useNuxtApp()
      const updated = (await $api.patch<ApiResponse<MarketingTrend>>(`/marketing/trends/${id}`, changes)).data.data
      this.trends = upsert(this.trends, updated)
      return updated
    },
    async removeTrend (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/trends/${id}`)
      this.trends = this.trends.filter(trend => trend.id !== id)
    },

    async fetchHooks (params: { q?: string, channel?: SocialChannel, limit?: number } = {}): Promise<MarketingHookLibrary> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<MarketingHookLibrary>>('/marketing/hooks', { params })).data.data
    },
    async addHook (payload: MarketingHookPayload): Promise<MarketingSavedHook> {
      const { $api } = useNuxtApp()
      return (await $api.post<ApiResponse<MarketingSavedHook>>('/marketing/hooks', payload)).data.data
    },
    async removeHook (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/hooks/${id}`)
    },
  },
})
