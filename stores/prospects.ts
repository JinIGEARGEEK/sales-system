import { PROSPECT_CONVERTED_STATUS } from '~/constants/mockData'

// Real API-backed store. Mirrors stores/leads.ts one funnel stage earlier:
// Prospect delete is also a *soft* delete, recoverable via trash/restore.
const parseDates = (prospect: Prospect): Prospect => ({
  ...prospect,
  created_at: new Date(prospect.created_at),
  deleted_at: prospect.deleted_at ? new Date(prospect.deleted_at) : prospect.deleted_at,
})

export const useProspectsStore = defineStore('prospects', {
  state: () => ({
    items: [] as Prospect[],
    total: 0,
    page: 1,
    // Trash (soft-deleted rows) is kept fully separate from `items` so the
    // regular list is never polluted by deleted_at-set records.
    trashItems: [] as Prospect[],
    trashTotal: 0,
    trashPage: 1,
  }),
  actions: {
    async fetchAll (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Prospect[]>>('/prospects', {
        params: { per_page: 200, ...params },
      })
      this.items = response.data.data.map(parseDates)
      this.total = response.data.total
      this.page = response.data.page
      return this.items
    },
    // The latest converted Potential Customers, for the board's read-only
    // Converted lane; leaves `items` (the open ones) alone.
    async fetchConverted (limit: number): Promise<{ items: Prospect[], total: number }> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Prospect[]>>('/prospects', {
        params: { status: PROSPECT_CONVERTED_STATUS, per_page: limit },
      })
      return { items: response.data.data.map(parseDates), total: response.data.total }
    },
    // Server-paginated fetch; see stores/leads.ts's fetchList for why this
    // deliberately does NOT touch `items`/`total`/`page` above.
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Prospect[]>>('/prospects', { params })
      return {
        items: response.data.data.map(parseDates),
        total: response.data.total,
        page: response.data.page,
        totalPage: response.data.total_page,
      }
    },
    // POST answers 409 on a same-email/phone duplicate (useDuplicateConflict);
    // `allowDuplicate` resends with ?allow_duplicate=true to create it anyway.
    async add (prospect: Omit<Prospect, 'id' | 'position'>, options: CreateOptions = {}): Promise<Prospect> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Prospect>>('/prospects', prospect, createParams(options))
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    async update (id: number, changes: ProspectUpdatePayload): Promise<Prospect> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Prospect>>(`/prospects/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(p => p.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Partial update (PATCH /prospects/:id, API 2026-12-12): only the keys in
    // `changes` change server-side; an explicit null clears a nullable field.
    // For one- or few-field edits of a loaded record; full forms use update().
    async patch (id: number, changes: ProspectPatchPayload): Promise<Prospect> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Prospect>>(`/prospects/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(p => p.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Kanban board's own narrow move endpoint (status+position only); unlike
    // update() above, this never risks blanking the rest of the record, so
    // the board's drag-move no longer needs to resend the Prospect's full
    // state. position is the board's own computed drop-index within the
    // destination status lane (PipelineBoard.vue): omitted for the mobile
    // dropdown-move, which the backend then auto-appends to the end of the
    // destination lane.
    async updateStatus (id: number, status: string, position?: number): Promise<Prospect> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Prospect>>(`/prospects/${id}/status`, { status, position })
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(p => p.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/prospects/${id}`)
      this.items = this.items.filter(p => p.id !== id)
    },
    ...createFetchOneAction<Prospect>('/prospects', parseDates),
    ...createConsentAction<Prospect>('/prospects'),
    ...createPreviewStatusAction<Prospect>(),
    ...createDuplicatesActions('/prospects'),
    ...createBulkResourceActions<Prospect>('/prospects', parseDates),
    async convert (id: number, payload: { company_id?: number, contact_id?: number, lead?: { assigned_to?: number | null } }): Promise<{ lead: Lead, company: Company, contact: Contact }> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<{ lead: Lead, company: Company, contact: Contact }>>(`/prospects/${id}/convert`, payload)
      return response.data.data
    },
  },
})
