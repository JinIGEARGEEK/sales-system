// Team Board cards (GET/POST /team-board/cards, PATCH /team-board/cards/:id,
// PATCH /team-board/cards/:id/move, DELETE): standalone team work, not tied to
// a Prospect/Lead/Deal. `items` holds the cards the board last loaded. Also
// the card's comments and history (read per open dialog, not cached here), the
// label suggestions, and the Trash list (createTrashActions).
const parseCard = (card: TeamBoardCard): TeamBoardCard => ({
  ...card,
  due_date: toDateOnly(card.due_date),
  assignee_ids: card.assignee_ids ?? [],
  labels: card.labels ?? [],
  checklist: card.checklist ?? [],
  recurrence: card.recurrence ?? 'none',
  comment_count: card.comment_count ?? 0,
  attachment_count: card.attachment_count ?? 0,
  created_at: new Date(card.created_at),
  updated_at: new Date(card.updated_at),
  completed_at: card.completed_at ? new Date(card.completed_at) : null,
  deleted_at: card.deleted_at ? new Date(card.deleted_at) : null,
})

const parseComment = (comment: TeamBoardComment): TeamBoardComment => ({
  ...comment,
  mentioned_user_ids: comment.mentioned_user_ids ?? [],
  created_at: new Date(comment.created_at),
  updated_at: new Date(comment.updated_at),
})

const parseHistory = (entry: TeamBoardHistoryEntry): TeamBoardHistoryEntry => ({
  ...entry,
  details: entry.details ?? null,
  created_at: new Date(entry.created_at),
})

// GET /team-board/cards caps per_page at 500; the board loads every page.
const PER_PAGE = 500
const MAX_PAGES = 20

export const useTeamBoardStore = defineStore('teamBoard', {
  state: () => ({
    items: [] as TeamBoardCard[],
    // Trash page (Admin / Sales Manager): GET /team-board/cards/trash.
    trashItems: [] as TeamBoardCard[],
    trashTotal: 0,
    trashPage: 1,
  }),
  actions: {
    ...createTrashActions<TeamBoardCard>('/team-board/cards', parseCard),
    // The cards matching `params` (search `q`, `assigned_to` (a user id, "unassigned"), `mine`, `priority`, `label`,
    // `due`, `done_within_days`, ...),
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
    // due_date; assignee_ids: [] clears the assignees.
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
    // The label suggestions (every label in use).
    async fetchLabels (): Promise<string[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<{ data: string[] }>('/team-board/labels')
      return Array.isArray(response.data.data) ? response.data.data : []
    },
    // Comments, oldest first. One request: the API's per_page cap is 200.
    async fetchComments (cardId: number): Promise<TeamBoardComment[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<TeamBoardComment[]>>(`/team-board/cards/${cardId}/comments`, { params: { per_page: 200 } })
      return response.data.data.map(parseComment)
    },
    async addComment (cardId: number, body: string, mentionedUserIds: number[]): Promise<TeamBoardComment> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<TeamBoardComment>>(`/team-board/cards/${cardId}/comments`, {
        body,
        ...(mentionedUserIds.length ? { mentioned_user_ids: mentionedUserIds } : {}),
      })
      this.adjustCount(cardId, 'comment_count', 1)
      return parseComment(response.data.data)
    },
    async updateComment (id: number, body: string, mentionedUserIds: number[]): Promise<TeamBoardComment> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<TeamBoardComment>>(`/team-board/comments/${id}`, {
        body,
        ...(mentionedUserIds.length ? { mentioned_user_ids: mentionedUserIds } : {}),
      })
      return parseComment(response.data.data)
    },
    async removeComment (cardId: number, id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/team-board/comments/${id}`)
      this.adjustCount(cardId, 'comment_count', -1)
    },
    // Newest first.
    async fetchHistory (cardId: number): Promise<TeamBoardHistoryEntry[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<TeamBoardHistoryEntry[]>>(`/team-board/cards/${cardId}/history`, { params: { per_page: 200 } })
      return response.data.data.map(parseHistory)
    },
    // Keeps a card's comment/attachment counters in step with what the dialog
    // just did (the board's face shows them) without refetching the board.
    adjustCount (id: number, key: 'comment_count' | 'attachment_count', delta: number) {
      const card = this.items.find(item => item.id === id)
      if (card) card[key] = Math.max(0, card[key] + delta)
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
