// Real API-backed store. Contact delete is a *soft* delete (§5 of api-system-spec.md):
// the DELETE endpoint returns 204 and sets deleted_at server-side, excluding the row
// from subsequent GET /contacts responses; so we splice it out of `items` locally
// too, same as Leads/Deals. It stays recoverable via GET /contacts/trash +
// POST /contacts/:id/restore (see trashItems below).
const parseDates = (contact: Contact): Contact => ({
  ...contact,
  created_at: new Date(contact.created_at),
  deleted_at: contact.deleted_at ? new Date(contact.deleted_at) : contact.deleted_at,
})

export const useContactsStore = defineStore('contacts', {
  state: () => ({
    items: [] as Contact[],
    total: 0,
    page: 1,
    // Trash (soft-deleted rows) is kept fully separate from `items` so the
    // regular list is never polluted by deleted_at-set records.
    trashItems: [] as Contact[],
    trashTotal: 0,
    trashPage: 1,
  }),
  getters: {
    nameById: state => (id: number) => state.items.find(c => c.id === id)?.name || '-',
    // Accepts number, string, or null/undefined so callers backed by either a
    // select's string v-model or InputCompanySelect's number|null one (e.g. a
    // company_id form field) don't need to coerce first. A null/undefined
    // companyId matches nothing (no Contact has a null company_id) rather
    // than throwing.
    byCompany: state => (companyId: number | string | null | undefined) => state.items.filter(c => String(c.company_id) === String(companyId)),
    // The one Contact flagged is_primary for a Company, if any (FR-CRM-012).
    primaryByCompany: state => (companyId: number | string | null | undefined) =>
      state.items.find(c => String(c.company_id) === String(companyId) && c.is_primary),
  },
  actions: {
    // Server enforces at-most-one-Primary-per-Company by clearing every other
    // Contact's is_primary when this one is saved true; mirror that locally
    // so the list/company-detail views don't show two Primary badges until a
    // refetch happens to occur.
    clearOtherPrimaries (companyId: number, exceptId: number) {
      this.items = this.items.map(c =>
        c.company_id === companyId && c.id !== exceptId && c.is_primary ? { ...c, is_primary: false } : c)
    },
    async fetchAll (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Contact[]>>('/contacts', {
        params: { per_page: 200, ...params },
      })
      this.items = response.data.data.map(parseDates)
      this.total = response.data.total
      this.page = response.data.page
      return this.items
    },
    // Server-paginated fetch used by the Contacts list page and by
    // search-as-you-type pickers/search boxes. Deliberately does NOT touch
    // `items`/`total`/`page` above: see stores/companies.ts's fetchAll for
    // why that cache is capped and what still relies on it.
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Contact[]>>('/contacts', { params })
      return {
        items: response.data.data.map(parseDates),
        total: response.data.total,
        page: response.data.page,
        totalPage: response.data.total_page,
      }
    },
    // POST answers 409 on a same-email/phone duplicate (useDuplicateConflict);
    // `allowDuplicate` resends with ?allow_duplicate=true to create it anyway.
    async add (contact: Omit<Contact, 'id'>, options: CreateOptions = {}): Promise<Contact> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Contact>>('/contacts', contact, createParams(options))
      const created = parseDates(response.data.data)
      this.items.push(created)
      if (created.is_primary) this.clearOtherPrimaries(created.company_id, created.id)
      return created
    },
    async update (id: number, changes: ContactUpdatePayload): Promise<Contact> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Contact>>(`/contacts/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(c => c.id === id)
      if (index !== -1) this.items[index] = updated
      if (updated.is_primary) this.clearOtherPrimaries(updated.company_id, updated.id)
      return updated
    },
    // Partial update (PATCH /contacts/:id, API 2026-12-12): only the keys in
    // `changes` change server-side; an explicit null clears a nullable field.
    // For one- or few-field edits of a loaded record; full forms use update().
    async patch (id: number, changes: ContactPatchPayload): Promise<Contact> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Contact>>(`/contacts/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(c => c.id === id)
      if (index !== -1) this.items[index] = updated
      if (updated.is_primary) this.clearOtherPrimaries(updated.company_id, updated.id)
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/contacts/${id}`)
      this.items = this.items.filter(c => c.id !== id)
    },
    ...createFetchOneAction<Contact>('/contacts', parseDates),
    ...createConsentAction<Contact>('/contacts'),
    ...createMergeAction<Contact>('/contacts', parseDates),
    ...createDuplicatesActions('/contacts'),
    ...createTrashActions<Contact>('/contacts', parseDates),
  },
})
