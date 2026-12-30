// Social results: posts and daily totals typed in or imported (the CRM never
// calls a social platform), and GET /marketing/insights, which works out
// everything the Overview and Analytics show. `work` is the open work count
// behind the nav badges.
const PER_PAGE = 100

export const useMarketingResultsStore = defineStore('marketingResults', {
  state: () => ({
    insights: null as MarketingInsights | null,
    work: null as MarketingWork | null,
    // Goes up with every number saved, from any dialog: an open Overview or
    // Analytics reloads (useMarketingInsights).
    changes: 0,
    // While several writes run as one (saveEach): what to read again after.
    batch: null as { work: boolean, numbers: boolean } | null,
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
      if (this.batch) this.batch.work = true
      else if (this.work) this.loadWork()
    },
    numbersSaved () {
      if (this.batch) this.batch.numbers = true
      else this.changes++
    },
    // One write per item, in order, up to the first that fails: a round of
    // results or approvals. The badges and an open overview are read again
    // once at the end, not after each.
    async saveEach<T> (items: readonly T[], write: (item: T) => Promise<unknown>): Promise<{ done: number, error: unknown }> {
      const batch = { work: false, numbers: false }
      this.batch = batch
      let done = 0
      let error: unknown = null
      try {
        for (const item of items) {
          await write(item)
          done++
        }
      } catch (err) {
        error = err
      }
      const after = this.batch ?? batch
      this.batch = null
      // Reloading the overview's numbers brings the counts too.
      if (after.numbers) this.numbersSaved()
      if (after.work) this.refreshWork()
      return { done, error }
    },

    async addPost (payload: SocialPostPayload): Promise<SocialPost> {
      const { $api } = useNuxtApp()
      const post = (await $api.post<ApiResponse<SocialPost>>('/marketing/social-posts', payload)).data.data
      this.numbersSaved()
      return post
    },
    async patchPost (id: number, changes: Partial<SocialPostPayload>): Promise<SocialPost> {
      const { $api } = useNuxtApp()
      const post = (await $api.patch<ApiResponse<SocialPost>>(`/marketing/social-posts/${id}`, changes)).data.data
      this.numbersSaved()
      return post
    },
    async removePost (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/social-posts/${id}`)
      this.numbersSaved()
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
      const stat = (await $api.put<ApiResponse<SocialDailyStat>>('/marketing/social-stats', payload)).data.data
      this.numbersSaved()
      return stat
    },
    async removeStat (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/social-stats/${id}`)
      this.numbersSaved()
    },

    async importRows (kind: 'posts' | 'stats', channel: SocialChannel, rows: Record<string, string | number>[]): Promise<SocialImportResult> {
      const { $api } = useNuxtApp()
      const path = kind === 'posts' ? '/marketing/social-posts/import' : '/marketing/social-stats/import'
      const result = (await $api.post<ApiResponse<SocialImportResult>>(path, { channel, rows })).data.data
      this.numbersSaved()
      return result
    },
  },
})
