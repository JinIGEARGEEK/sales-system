// The content board (/marketing/contents, api-system-spec.md §7.10): cards
// from idea to posted, their post schedule and history. `items` holds what
// the open page last loaded (the board, the ideas, a calendar month). A
// card's stage scheduled/posted follows its posts server-side, so every write
// answers the whole card and `replace` puts it back in `items`.
const parseCard = (card: ContentCard): ContentCard => ({
  ...card,
  due_date: toDateOnly(card.due_date),
  drop_reason: card.drop_reason ?? '',
  repeat: card.repeat ?? 'none',
  hook_options: card.hook_options ?? [],
  captions: card.captions ?? {},
  assignee_ids: card.assignee_ids ?? [],
  posts: (card.posts ?? []).map(post => ({ ...post, post_date: toDateOnly(post.post_date) ?? post.post_date })),
})

// GET /marketing/contents caps per_page at 500.
const PER_PAGE = 500
const MAX_PAGES = 20

export interface ContentListParams {
  // One stage or several, comma-separated.
  stage?: string
  assigned_to?: number
  q?: string
  posted_within_days?: number
  post_from?: string
  post_to?: string
  // Posted cards with a post that still needs its numbers.
  results_due?: boolean
  // Cards with a post still to go out or failed, however old.
  open_posts?: boolean
}

export const useMarketingContentStore = defineStore('marketingContent', {
  state: () => ({
    items: [] as ContentCard[],
  }),
  actions: {
    // Every matching card. Doesn't touch `items`: the page assigns it only
    // when this was its latest request.
    async fetchAll (params: ContentListParams = {}): Promise<ContentCard[]> {
      const { $api } = useNuxtApp()
      const cards: ContentCard[] = []
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await $api.get<ApiResponse<ContentCard[]>>('/marketing/contents', { params: { ...params, page, per_page: PER_PAGE } })
        cards.push(...response.data.data.map(parseCard))
        if (page >= response.data.total_page) break
      }
      return cards
    },
    async fetchOne (id: number): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ContentCard>>(`/marketing/contents/${id}`, { skipErrorRedirect: true })
      return parseCard(response.data.data)
    },
    async add (payload: ContentCardCreate): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<ContentCard>>('/marketing/contents', payload)
      return this.saved(response.data.data)
    },
    // Only the keys sent change; `stage` moves the card.
    async patch (id: number, changes: ContentCardPatch): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<ContentCard>>(`/marketing/contents/${id}`, changes)
      return this.saved(response.data.data)
    },
    async remove (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/marketing/contents/${id}`)
      this.items = this.items.filter(card => card.id !== id)
      useMarketingResultsStore().refreshWork()
    },
    // The whole plan: a channel left out is cancelled unless it is posted.
    async schedule (id: number, posts: ContentScheduleSlot[], captions: ContentCaptions): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<ContentCard>>(`/marketing/contents/${id}/schedule`, { posts, captions })
      return this.saved(response.data.data)
    },
    async cancelSchedule (id: number): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.delete<ApiResponse<ContentCard>>(`/marketing/contents/${id}/schedule`)
      return this.saved(response.data.data)
    },
    async patchPost (postId: number, changes: ContentPostPatch): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<ContentCard>>(`/marketing/posts/${postId}`, changes)
      return this.saved(response.data.data)
    },
    // A posted post's numbers, kept once for every page that shows them.
    async saveResults (postId: number, results: ContentResultsPayload): Promise<ContentCard> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<ContentCard>>(`/marketing/posts/${postId}/results`, results)
      useMarketingResultsStore().numbersSaved()
      return this.replace(parseCard(response.data.data))
    },
    // Newest first.
    async fetchHistory (id: number): Promise<ContentHistoryEntry[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<ContentHistoryEntry[]>>(`/marketing/contents/${id}/history`, { params: { per_page: 200 } })
      return response.data.data.map(entry => ({ ...entry, details: entry.details ?? null }))
    },
    // A write's answer: into `items`, and the nav badges recount.
    saved (raw: ContentCard): ContentCard {
      const card = this.replace(parseCard(raw))
      useMarketingResultsStore().refreshWork()
      return card
    },
    replace (card: ContentCard): ContentCard {
      const index = this.items.findIndex(item => item.id === card.id)
      if (index === -1) this.items.push(card)
      else this.items[index] = card
      return card
    },
  },
})
