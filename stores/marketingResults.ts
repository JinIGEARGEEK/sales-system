// Social results: posts and daily totals typed in or imported (the CRM never
// calls a social platform), and GET /marketing/insights, which works out
// everything the Overview and Analytics show. `work` is the open work count
// behind the nav badges.
const PER_PAGE = 100

export const useMarketingResultsStore = defineStore('marketingResults', {
  state: () => ({
    insights: null as MarketingInsights | null,
    work: null as MarketingWork | null,
  }),
  actions: {
    async fetchInsights (channel?: SocialChannel): Promise<MarketingInsights> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<MarketingInsights>>('/marketing/insights', { params: { channel }, skipErrorRedirect: true })
      this.work = response.data.data.work
      return response.data.data
    },
    // The nav badges. Quiet: a failed count is no reason for a toast.
    async loadWork (): Promise<void> {
      await this.fetchInsights().catch(() => {})
    },
    // After a write that can change the counts, once they are on screen.
    refreshWork () {
      if (this.work) this.loadWork()
    },

    async addPost (payload: SocialPostPayload): Promise<SocialPost> {
      const { $api } = useNuxtApp()
      return (await $api.post<ApiResponse<SocialPost>>('/marketing/social-posts', payload)).data.data
    },
    async patchPost (id: number, changes: Partial<SocialPostPayload>): Promise<SocialPost> {
      const { $api } = useNuxtApp()
      return (await $api.patch<ApiResponse<SocialPost>>(`/marketing/social-posts/${id}`, changes)).data.data
    },
    async removePost (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/social-posts/${id}`)
    },

    // The newest recorded days of one channel.
    async fetchStats (channel: SocialChannel): Promise<SocialDailyStat[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<SocialDailyStat[]>>('/marketing/social-stats', { params: { channel, per_page: PER_PAGE } })
      return response.data.data.map(stat => ({ ...stat, day: toDateOnly(stat.day) ?? stat.day }))
    },
    // Sets one channel's day; a number left out is kept.
    async saveStat (payload: Pick<SocialDailyStat, 'channel' | 'day'> & Partial<SocialDailyStatPayload>): Promise<SocialDailyStat> {
      const { $api } = useNuxtApp()
      return (await $api.put<ApiResponse<SocialDailyStat>>('/marketing/social-stats', payload)).data.data
    },
    async removeStat (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/social-stats/${id}`)
    },

    async importRows (kind: 'posts' | 'stats', channel: SocialChannel, rows: Record<string, string | number>[]): Promise<SocialImportResult> {
      const { $api } = useNuxtApp()
      const path = kind === 'posts' ? '/marketing/social-posts/import' : '/marketing/social-stats/import'
      return (await $api.post<ApiResponse<SocialImportResult>>(path, { channel, rows })).data.data
    },
  },
})
