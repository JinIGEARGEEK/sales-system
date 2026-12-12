// Real API-backed store. Company delete is a *soft* delete (§4 of api-system-spec.md):
// the DELETE endpoint returns 204 and sets deleted_at server-side, excluding the row
// from subsequent GET /companies responses; so we splice it out of `items` locally
// too, same as Leads/Deals. It stays recoverable via GET /companies/trash +
// POST /companies/:id/restore (see trashItems below).
const parseDates = (company: Company): Company => ({
  ...company,
  created_at: new Date(company.created_at),
  updated_at: new Date(company.updated_at),
  deleted_at: company.deleted_at ? new Date(company.deleted_at) : company.deleted_at,
})

// PUT /companies/:id replaces every mapped field (CLAUDE.md, design-system.md
// §8), so an update() built from an existing record resends all of them with
// just `changes` swapped in; same as fullDealUpdatePayload() in stores/deals.ts.
// legal_name/address/tax_id are optional on Company but always sent by the API
// (null when unset), hence the `?? null`. custom_fields is left out on purpose
// (omitted = kept, see fullDealUpdatePayload).
export const fullCompanyUpdatePayload = (company: Company, changes: Partial<CompanyUpdatePayload> = {}): CompanyUpdatePayload => ({
  name: company.name,
  industry: company.industry,
  size: company.size,
  revenue_size: company.revenue_size,
  website: company.website,
  tags: company.tags,
  notes: company.notes,
  status: company.status,
  legal_name: company.legal_name ?? null,
  address: company.address ?? null,
  tax_id: company.tax_id ?? null,
  branch_code: company.branch_code ?? null,
  postal_code: company.postal_code ?? null,
  business_category: company.business_category ?? null,
  province: company.province ?? null,
  ...changes,
})

export const useCompaniesStore = defineStore('companies', {
  state: () => ({
    items: [] as Company[],
    total: 0,
    page: 1,
    // Trash (soft-deleted rows) is kept fully separate from `items` so the
    // regular list is never polluted by deleted_at-set records.
    trashItems: [] as Company[],
    trashTotal: 0,
    trashPage: 1,
  }),
  getters: {
    // Accepts null/undefined (not just number) so callers can pass an
    // optional FK straight through; e.g. Lead.company_id, which unlike
    // Deal/Contact's own company_id can be unset; without an extra guard
    // at every call site; a no-match (including a null/undefined id) falls
    // back to '-'.
    nameById: state => (id: number | null | undefined) => state.items.find(c => c.id === id)?.name || '-',
    // Case/whitespace-insensitive exact-match lookup; used by
    // components/Input/CompanySelect.vue to reuse an existing Company
    // instead of creating a near-duplicate when a typed name already
    // matches one differently cased/padded.
    findByName: state => (name: string) => state.items.find(c => c.name.trim().toLowerCase() === name.trim().toLowerCase()),
  },
  actions: {
    // Capped at 200 (the backend's own per-page ceiling, internal/utils/
    // response.go, anything higher silently falls back to the default 20,
    // it doesn't raise the cap) and ordered newest-first, so past ~200
    // companies this misses older ones, every plain `companyOptions =
    // computed(() => companiesStore.items.map(...))`-style dropdown built
    // from `items` inherits that limit. Fine for a picker whose full list
    // fits comfortably under 200; anything that must find one *specific*
    // Company regardless of scale (the detail page, CompanySelect) uses
    // fetchOne below instead.
    async fetchAll (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Company[]>>('/companies', {
        params: { per_page: 200, ...params },
      })
      this.items = response.data.data.map(parseDates)
      this.total = response.data.total
      this.page = response.data.page
      return this.items
    },
    // Server-paginated fetch used by the Companies list page and by
    // CompanySelect's search-as-you-type. Deliberately does NOT touch
    // `items`/`total`/`page` above: see fetchAll's own doc for why that
    // cache is capped and what still relies on it.
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Company[]>>('/companies', { params })
      return {
        items: response.data.data.map(parseDates),
        total: response.data.total,
        page: response.data.page,
        totalPage: response.data.total_page,
      }
    },
    // Exact tax_id (+ branch_code, when given) match on the server (not the
    // capped `items` cache) for duplicate warnings and the import's dedupe.
    // excludeId skips one Company (the one being edited). With no branch, a
    // Company that also has no branch wins over one that has a branch: that's
    // the pair the API treats as the same buyer (409), so it mustn't be
    // missed behind another branch. The page size covers every branch of one
    // tax ID in practice.
    async findByTaxId (taxId: string, branchCode?: string, excludeId?: number): Promise<Company | null> {
      const { items } = await this.fetchList({ tax_id: taxId, branch_code: branchCode, per_page: 50 })
      const others = items.filter(c => c.id !== excludeId)
      return (branchCode ? null : others.find(c => !c.branch_code)) ?? others[0] ?? null
    },
    async add (company: Omit<Company, 'id'>): Promise<Company> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Company>>('/companies', company)
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    async update (id: number, changes: CompanyUpdatePayload): Promise<Company> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<Company>>(`/companies/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(c => c.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Partial update (PATCH /companies/:id, API 2026-12-12): only the keys in
    // `changes` change server-side; an explicit null clears a nullable field.
    // For one- or few-field edits of a loaded record; full forms use update().
    async patch (id: number, changes: CompanyPatchPayload): Promise<Company> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Company>>(`/companies/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(c => c.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Official registry (DBD) lookup by tax ID, for prefilling a Company form.
    // The API answers 404 REGISTRY_NOT_FOUND / 503 REGISTRY_UNAVAILABLE:
    // the form explains both inline, so no redirect on the 404.
    async registryLookup (taxId: string): Promise<CompanyRegistry> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<CompanyRegistry>>('/companies/registry-lookup', {
        params: { tax_id: taxId },
        skipErrorRedirect: true,
      })
      return response.data.data
    },
    // Re-reads the registry for a saved Company's tax ID and stores the
    // snapshot (Company.registry); returns the updated Company. The loaded
    // record is patched in place (registry + updated_at only) rather than
    // replaced, so the detail page's watch(company) doesn't rehydrate its
    // form and drop unsaved edits: the refresh changes nothing else.
    async refreshRegistry (id: number): Promise<Company> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Company>>(`/companies/${id}/registry/refresh`)
      const updated = parseDates(response.data.data)
      const existing = this.items.find(c => c.id === id)
      if (existing) {
        existing.registry = updated.registry ?? null
        existing.updated_at = updated.updated_at
      }
      return updated
    },
    addTag (id: number, tag: string) {
      const company = this.items.find(c => c.id === id)
      if (company && !company.tags.includes(tag)) {
        company.tags.push(tag)
      }
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/companies/${id}`)
      this.items = this.items.filter(c => c.id !== id)
    },
    // The generic import (CrmImportMappedModal): rows already mapped onto
    // Company/Contact fields. The API dedupes them like its CSV imports
    // (website domain/name, email within the Company) and reports per row.
    async importRows (rows: MappedImportRowPayload[]): Promise<MappedImportResult> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<MappedImportResult>>('/companies/import/rows', { rows })
      return response.data.data
    },
    ...createFetchOneAction<Company>('/companies', parseDates),
    ...createMergeAction<Company>('/companies', parseDates),
    ...createTrashActions<Company>('/companies', parseDates),
  },
})
