// Where Sales and Marketing meet (api-system-spec.md §7.10 "With Sales"):
// ideas sent in from the CRM, live posts to pass on to a customer, and what
// became of the people Marketing handed over. Every read answers the caller;
// only a page shows these, so nothing is cached.
export interface SharedContentParams {
  q?: string
  card_id?: number
  page: number
  per_page: number
}

const toPage = <T>(response: { data: ApiResponse<T[]> }) => ({
  items: response.data.data,
  total: response.data.total,
  totalPage: response.data.total_page,
})

export const useMarketingSalesStore = defineStore('marketingSales', {
  actions: {
    async sendIdea (payload: IdeaRequestPayload): Promise<IdeaRequest> {
      const { $api } = useNuxtApp()
      return (await $api.post<ApiResponse<IdeaRequest>>('/marketing/idea-requests', payload)).data.data
    },
    // The signed-in user's own, newest first.
    async fetchMyIdeas (params: { page: number, per_page: number }) {
      const { $api } = useNuxtApp()
      return toPage(await $api.get<ApiResponse<IdeaRequest[]>>('/marketing/idea-requests', { params }))
    },
    // Live posts, newest first.
    async fetchShared (params: SharedContentParams) {
      const { $api } = useNuxtApp()
      return toPage(await $api.get<ApiResponse<SharedContent[]>>('/marketing/shared-content', { params }))
    },
    // Up to 50 scheduled or posted cards for a picker; `include` is always in
    // the answer (a record's current one).
    async fetchPostOptions (params: { q?: string, include?: number } = {}): Promise<{ id: number, title: string }[]> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<{ id: number, title: string }[]>>('/marketing/post-options', { params, skipErrorRedirect: true })).data.data
    },
    async fetchHandover (days: number): Promise<MarketingHandover> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<MarketingHandover>>('/marketing/handover', { params: { days }, skipErrorRedirect: true })).data.data
    },
    async fetchContentLeads (days: number): Promise<ContentLeadsRow[]> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<ContentLeadsRow[]>>('/marketing/content-leads', { params: { days }, skipErrorRedirect: true })).data.data
    },
  },
})
