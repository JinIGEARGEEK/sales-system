// Team Board cards (GET/POST /team-board/cards, PATCH /team-board/cards/:id,
// PATCH /team-board/cards/:id/move, DELETE): standalone team work, not tied to
// a Prospect/Lead/Deal. `items` holds the cards the board last loaded.
const parseCard = (card: TeamBoardCard): TeamBoardCard => ({
  ...card,
  due_date: toDateOnly(card.due_date),
  created_at: new Date(card.created_at),
  updated_at: new Date(card.updated_at),
  completed_at: card.completed_at ? new Date(card.completed_at) : null,
})

// GET /team-board/cards caps per_page at 500; the board loads every page.
const PER_PAGE = 500
const MAX_PAGES = 20

export const useTeamBoardStore = defineStore('teamBoard', {
  state: () => ({
    items: [] as TeamBoardCard[],
  }),
  actions: {
    // The cards matching `params` (search `q`, `assigned_to`, `priority`, ...),
    // following the pages until the last one. Doesn't touch `items`: the board
    // assigns it only when this was its latest request (a slow earlier search
    // must not overwrite a newer answer).
    async fetchAll (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const cards: TeamBoardCard[] = []
      for (let page = 1; page <= MAX_PAGES; page++) {
        const response = await $api.get<ApiResponse<TeamBoardCard[]>>('/team-board/cards', {
          params: { ...params, page, per_page: PER_PAGE },
        })
        cards.push(...response.data.data.map(parseCard))
        if (page >= response.data.total_page) break
      }
      return cards
    },
    async add (payload: TeamBoardCreatePayload): Promise<TeamBoardCard> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<TeamBoardCard>>('/team-board/cards', payload)
      const created = parseCard(response.data.data)
      this.items.push(created)
      return created
    },
    // Only the keys in `changes` are sent (a true partial update); null clears
    // assigned_to / due_date.
    async patch (id: number, changes: TeamBoardPatchPayload): Promise<TeamBoardCard> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<TeamBoardCard>>(`/team-board/cards/${id}`, changes)
      return this.replace(parseCard(response.data.data))
    },
    // A drag/keyboard/menu move. `position` is the drop point inside the new
    // lane (omitted = the lane's end). `rebalanced` is true when the API
    // renumbered that lane (X-Lane-Rebalanced), so the other cards' cached
    // positions are stale and the caller must refetch.
    async move (id: number, status: TeamBoardStatus, position?: number): Promise<{ card: TeamBoardCard, rebalanced: boolean }> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<TeamBoardCard>>(`/team-board/cards/${id}/move`, {
        status,
        ...(position === undefined ? {} : { position }),
      })
      const card = this.replace(parseCard(response.data.data))
      return { card, rebalanced: String(response.headers?.['x-lane-rebalanced']) === 'true' }
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/team-board/cards/${id}`)
      this.items = this.items.filter(card => card.id !== id)
    },
    // Puts the saved card in `items` (in place, so the board keeps its order).
    replace (card: TeamBoardCard): TeamBoardCard {
      const index = this.items.findIndex(item => item.id === card.id)
      if (index === -1) this.items.push(card)
      else this.items[index] = card
      return card
    },
    // The optimistic half of a move: the card in its new lane and place before
    // the API answers. Returns what to restore if the move fails.
    previewMove (id: number, status: TeamBoardStatus, position: number | undefined): TeamBoardCard | undefined {
      const index = this.items.findIndex(item => item.id === id)
      const before = this.items[index]
      if (!before) return undefined
      this.items[index] = { ...before, status, position: position ?? this.endOfLane(status) }
      return before
    },
    endOfLane (status: TeamBoardStatus): number {
      return this.items.filter(card => card.status === status).reduce((max, card) => Math.max(max, card.position), 0) + 1
    },
  },
})
