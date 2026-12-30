// Marketing mode's settings (GET/PUT /marketing/settings): who gets a card
// entering production, how many days each stage gets, the suggested post
// times and caption endings, and the page tracked links open. The API answers its defaults until someone saves.
export const useMarketingSettingsStore = defineStore('marketingSettings', {
  state: () => ({
    settings: {
      video_maker_id: null,
      graphics_maker_id: null,
      stage_days: { ...DEFAULT_CONTENT_STAGE_DAYS },
      channels: DEFAULT_CONTENT_CHANNELS.map(channel => ({ ...channel })),
      website_url: '',
    } as MarketingSettings,
    loaded: false,
  }),
  actions: {
    async fetch (): Promise<MarketingSettings> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<MarketingSettings>>('/marketing/settings', { skipErrorRedirect: true })
      this.settings = response.data.data
      this.loaded = true
      return this.settings
    },
    async ensureLoaded (): Promise<MarketingSettings> {
      return this.loaded ? this.settings : this.fetch()
    },
    async save (settings: MarketingSettings): Promise<MarketingSettings> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<MarketingSettings>>('/marketing/settings', settings)
      this.settings = response.data.data
      this.loaded = true
      return this.settings
    },
  },
})
