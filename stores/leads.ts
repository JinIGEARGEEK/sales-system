// Real API-backed store. Lead delete is a *soft* delete: DELETE /leads/:id sets
// deleted_at and splices the record out of `items`, but it stays recoverable via
// GET /leads/trash + POST /leads/:id/restore (see trashItems below).
const parseDates = (lead: Lead): Lead => ({
  ...lead,
  created_at: new Date(lead.created_at),
  deleted_at: lead.deleted_at ? new Date(lead.deleted_at) : lead.deleted_at,
})

export const useLeadsStore = defineStore('leads', {
  state: () => ({
    items: [] as Lead[],
    total: 0,
    page: 1,
    // Trash (soft-deleted rows) is kept fully separate from `items` so the
    // regular list is never polluted by deleted_at-set records.
    trashItems: [] as Lead[],
    trashTotal: 0,
    trashPage: 1,
  }),
  actions: {
    async fetchAll (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Lead[]>>('/leads', {
        params: { per_page: 200, ...params },
      })
      this.items = response.data.data.map(parseDates)
      this.total = response.data.total
      this.page = response.data.page
      return this.items
    },
    // Server-paginated fetch used by the Leads list page (search/filter/sort/page
    // all round-trip to GET /leads) and by search-as-you-type pickers/search
    // boxes. Deliberately does NOT touch `items`/`total`/`page` above: see
    // stores/companies.ts's fetchAll for why that cache is capped and what
    // still relies on it. Mixing the two would silently truncate those
    // callers to whatever page the list view last landed on.
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Lead[]>>('/leads', { params })
      return {
        items: response.data.data.map(parseDates),
        total: response.data.total,
        page: response.data.page,
        totalPage: response.data.total_page,
      }
    },
    // GET /leads/status-counts: Lead counts per status under the same
    // filters as fetchList (its `status` is ignored). A status with no Leads
    // is absent from the result. Not cached; it follows the list's filters.
    async fetchStatusCounts (params?: Record<string, unknown>): Promise<Record<string, number>> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Record<string, number>>>('/leads/status-counts', { params })
      return response.data.data
    },
    // score/classification are server-computed (FR-CRM-006/007's
    // computeAndClassify runs on every Create/Update); excluded from the
    // create payload type since the client never supplies them, only reads
    // them back off the response.
    // POST answers 409 on a same-email/phone duplicate (useDuplicateConflict);
    // `allowDuplicate` resends with ?allow_duplicate=true to create it anyway.
    async add (lead: Omit<Lead, 'id' | 'score' | 'classification' | 'position'>, options: CreateOptions = {}): Promise<Lead> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Lead>>('/leads', lead, createParams(options))
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    // classification may be set to 'sql' here as a manual override (FR-CRM-007);
    // score stays server-computed only, excluded same as in add() above.
    async update (id: number, changes: LeadUpdatePayload): Promise<Lead> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Lead>>(`/leads/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(l => l.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Partial update (PATCH /leads/:id, API 2026-12-12): only the keys in
    // `changes` change server-side; an explicit null clears a nullable field.
    // For one- or few-field edits of a loaded record; full forms use update().
    async patch (id: number, changes: LeadPatchPayload): Promise<Lead> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Lead>>(`/leads/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(l => l.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Kanban board's own narrow move endpoint (status+position only); unlike
    // update() above, this never risks blanking the rest of the record, so
    // the board's drag-move no longer needs to resend the Lead's full state.
    // position is the board's own computed drop-index within the destination
    // status lane (PipelineBoard.vue): omitted for the mobile dropdown-move,
    // which the backend then auto-appends to the end of the destination lane.
    // `disqualifiedReason` goes with a move into the Disqualified stage
    // (useLeadStatusMove asks for it); the API clears it on any other move.
    async updateStatus (id: number, status: LeadStatus, position?: number, disqualifiedReason?: LeadDisqualifyReason): Promise<Lead> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Lead>>(`/leads/${id}/status`, {
        status,
        position,
        ...(disqualifiedReason ? { disqualified_reason: disqualifiedReason } : {}),
      })
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(l => l.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/leads/${id}`)
      this.items = this.items.filter(l => l.id !== id)
    },
    ...createFetchOneAction<Lead>('/leads', parseDates),
    ...createConsentAction<Lead>('/leads'),
    ...createBulkResourceActions<Lead>('/leads', parseDates),
    async convert (id: number, payload: { company_id?: number, contact_id?: number, deal: Partial<Deal> & { title: string, value: number, stage: DealStage } }): Promise<{ deal: Deal, company: Company, contact: Contact }> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<{ deal: Deal, company: Company, contact: Contact }>>(`/leads/${id}/convert`, payload)
      return response.data.data
    },
    // Not cached in `items`; a lightweight, on-demand read for the Lead
    // detail page's "How is this calculated?" breakdown popover, recomputed
    // live server-side each call.
    async fetchScoreBreakdown (id: number): Promise<LeadScoreBreakdown> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadScoreBreakdown>>(`/leads/${id}/score-breakdown`)
      return response.data.data
    },
    // GET /leads/:id/duplicates (API 2026-12-12): other Leads and Contacts
    // sharing this Lead's email or phone. Not cached; the detail page's
    // "Possible duplicate" note reads it on load and after a save.
    async fetchDuplicates (id: number): Promise<LeadDuplicates> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadDuplicates>>(`/leads/${id}/duplicates`, { skipErrorRedirect: true })
      return response.data.data
    },
    // Folds in a Lead returned by POST /prospects/:id/convert (raw, unparsed
    // dates); mirrors dealsStore.receiveConverted's role for Lead→Deal.
    receiveConverted (lead: Lead): Lead {
      const parsed = parseDates(lead)
      this.items.push(parsed)
      return parsed
    },
  },
})
