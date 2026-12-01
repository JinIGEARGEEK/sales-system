// Real API-backed store for the Admin-configurable lead-scoring criteria list
// (/admin/lead-scoring-criteria, FR-CRM-006/007) and the scoring model
// (caps/window/threshold) — clone of leadSources.ts's
// pattern. Delete is a *soft* delete: the DELETE endpoint returns 204 and
// flips `is_active` to false server-side, so we patch that locally instead
// of splicing the record out.
const parseDates = (criterion: LeadScoringCriterion): LeadScoringCriterion => ({
  ...criterion,
  created_at: new Date(criterion.created_at),
})

export const useLeadScoringCriteriaStore = defineStore('leadScoringCriteria', {
  state: () => ({
    items: [] as LeadScoringCriterion[],
    // The score's caps, Recency window, MQL threshold and active criteria —
    // readable by every sales role (GET /leads/scoring-model), unlike `items`.
    model: null as LeadScoringModel | null,
  }),
  actions: {
    async fetchAll () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadScoringCriterion[]>>('/admin/lead-scoring-criteria')
      this.items = response.data.data.map(parseDates)
      return this.items
    },
    async add (criterion: Omit<LeadScoringCriterion, 'id' | 'created_at'>): Promise<LeadScoringCriterion> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<LeadScoringCriterion>>('/admin/lead-scoring-criteria', criterion)
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    async update (id: number, changes: LeadScoringCriterionUpdatePayload): Promise<LeadScoringCriterion> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<LeadScoringCriterion>>(`/admin/lead-scoring-criteria/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(c => c.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // `skipErrorRedirect` for a caller (the guide page) that can fall back
    // to the defaults instead of leaving the page on a 403.
    async fetchModel (options: { skipErrorRedirect?: boolean } = {}): Promise<LeadScoringModel> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadScoringModel>>('/leads/scoring-model', { skipErrorRedirect: options.skipErrorRedirect })
      this.model = { ...response.data.data, criteria: response.data.data.criteria.map(parseDates) }
      return this.model
    },
    // PUT /admin/lead-scoring-model — a full replace (every field required,
    // the four maxes sum to 100); the API rescores every open Lead.
    async updateModel (payload: LeadScoringModelUpdatePayload): Promise<LeadScoringModel> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<LeadScoringModel>>('/admin/lead-scoring-model', payload)
      this.model = { ...response.data.data, criteria: response.data.data.criteria.map(parseDates) }
      return this.model
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/admin/lead-scoring-criteria/${id}`)
      const criterion = this.items.find(c => c.id === id)
      if (criterion) criterion.is_active = false
    },
  },
})
