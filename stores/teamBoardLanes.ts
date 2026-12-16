// The Team Board's lanes (GET /team-board/lanes for everyone, Admin CRUD at
// /admin/team-board-lanes). Mirrors stores/leadStages.ts: until the list has
// loaded (or if the API answers with none) the getters fall back to the seeded
// four, so the board never renders without lanes. A done lane (`is_done`) is
// where a card counts as complete; a card's `status` is its lane's `key`.
const parseDates = (lane: TeamBoardLane): TeamBoardLane => ({
  ...lane,
  description: lane.description ?? '',
  created_at: new Date(lane.created_at),
  updated_at: new Date(lane.updated_at),
})

const seededLane = (index: number): TeamBoardLane => {
  const seed = SEEDED_TEAM_BOARD_LANES[index]!
  return { ...seed, id: index + 1, sort_order: index + 1, is_active: true, created_at: new Date(0), updated_at: new Date(0) }
}
export const DEFAULT_TEAM_BOARD_LANES: TeamBoardLane[] = SEEDED_TEAM_BOARD_LANES.map((_, index) => seededLane(index))

let loading: Promise<unknown> | null = null

export const useTeamBoardLanesStore = defineStore('teamBoardLanes', {
  state: () => ({
    // Everything the last fetch returned: the board's page loads the active
    // lanes, the Admin tab (include_inactive) the retired ones too.
    items: [] as TeamBoardLane[],
  }),
  getters: {
    lanes: (state): TeamBoardLane[] => (state.items.length ? state.items : DEFAULT_TEAM_BOARD_LANES),
    // The board's columns, in configured order.
    activeLanes (): TeamBoardLane[] {
      return this.lanes.filter(lane => lane.is_active).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    },
    byKey () {
      return (key: string) => this.lanes.find(lane => lane.key === key)
    },
    isDone () {
      return (key: string) => !!this.byKey(key)?.is_done
    },
    // A new card's lane: the first active open lane.
    defaultKey (): string {
      return (this.activeLanes.find(lane => !lane.is_done) ?? this.activeLanes[0])?.key ?? 'todo'
    },
    laneColors (): Record<string, string> {
      return Object.fromEntries(this.activeLanes.map(lane => [lane.key, laneColorOrDefault(lane.color)]))
    },
    hasDoneLane (): boolean {
      return this.activeLanes.some(lane => lane.is_done)
    },
  },
  actions: {
    async fetchAll (includeInactive = false) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<TeamBoardLane[]>>('/team-board/lanes', {
        params: includeInactive ? { include_inactive: true } : undefined,
      })
      this.items = (Array.isArray(response.data.data) ? response.data.data : []).map(parseDates)
      return this.items
    },
    // For pages that only read the list: one request per page load, and a
    // failure just leaves the seeded lanes in place.
    ensureLoaded () {
      if (this.items.length) return Promise.resolve(this.items)
      loading ??= this.fetchAll().catch(() => []).finally(() => { loading = null })
      return loading
    },
    async add (lane: TeamBoardLaneCreatePayload): Promise<TeamBoardLane> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<TeamBoardLane>>('/admin/team-board-lanes', lane)
      const created = parseDates(response.data.data)
      await this.fetchAll(true)
      return created
    },
    async update (id: number, changes: TeamBoardLaneUpdatePayload): Promise<TeamBoardLane> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<TeamBoardLane>>(`/admin/team-board-lanes/${id}`, changes)
      const updated = parseDates(response.data.data)
      await this.fetchAll(true)
      return updated
    },
    // Delete retires the lane (the API refuses one that still holds cards with
    // LANE_NOT_EMPTY, and the last done/open lane); re-read to see how it ended.
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/admin/team-board-lanes/${id}`)
      await this.fetchAll(true)
    },
  },
})
