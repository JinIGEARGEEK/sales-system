// The Admin-configurable Lead status list (/admin/lead-stages). Mirrors
// stores/prospectStages.ts, plus three meaning flags the rest of the app
// reads instead of literal names (an Admin can rename any status):
// - is_qualified_stage: where a Lead goes on conversion to a Deal, and what
//   reports count as "qualified" (at most one);
// - is_disqualified_stage: closed, not open work (at most one);
// - is_parked_stage: kept warm for later, not active work (e.g. Nurturing).
// Delete is a soft deactivate (204, `is_active` flips false server-side).
//
// Until the list has loaded — or if the API answers with none — the getters
// fall back to the seeded defaults, so a page never renders without statuses.
const parseDates = (stage: LeadStage): LeadStage => ({
  ...stage,
  created_at: new Date(stage.created_at),
})

const seeded = (id: number, name: string, flags: Partial<LeadStage> = {}): LeadStage => ({
  id, name, sort_order: id - 1, is_active: true,
  is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: false,
  stale_days: null, description: null, created_at: new Date(0), ...flags,
})

// What the API seeds (same names, order and flags).
export const DEFAULT_LEAD_STAGES: LeadStage[] = [
  seeded(1, 'New'),
  seeded(2, 'Contacted'),
  seeded(3, 'Qualified', { is_qualified_stage: true }),
  seeded(4, 'Nurturing', { is_parked_stage: true }),
  seeded(5, 'Disqualified', { is_disqualified_stage: true }),
]

// A status's meaning — at most one flag is set (the API refuses more).
// The one place that turns the flags into a meaning: the Pipeline Config
// table and form, colours and the getters below all read it.
export const leadStageMeaning = (stage?: Pick<LeadStage, 'is_qualified_stage' | 'is_disqualified_stage' | 'is_parked_stage'> | null): LeadStageMeaning => {
  if (stage?.is_qualified_stage) return 'qualified'
  if (stage?.is_disqualified_stage) return 'disqualified'
  if (stage?.is_parked_stage) return 'parked'
  return 'normal'
}

// "Converted" is the Overview Pipeline's lane for converted Leads; the API
// refuses it as a status name in any case.
export const isReservedLeadStageName = (name: string) => name.trim().toLowerCase() === 'converted'

let loading: Promise<unknown> | null = null

export const useLeadStagesStore = defineStore('leadStages', {
  state: () => ({
    items: [] as LeadStage[],
  }),
  getters: {
    stages: (state): LeadStage[] => (state.items.length ? state.items : DEFAULT_LEAD_STAGES),
    // Status pills/selects/lanes — active statuses only, in configured order.
    activeStages (): LeadStage[] {
      return this.stages.filter(s => s.is_active).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    },
    activeOptions (): Select[] {
      return this.activeStages.map(s => ({ label: s.name, value: s.name }))
    },
    // activeOptions, plus `current` when an Admin has since deactivated it —
    // so a Lead's select still shows the status it has.
    optionsWith () {
      return (current?: string | null): Select[] => !current || this.activeOptions.some(o => o.value === current)
        ? this.activeOptions
        : [...this.activeOptions, { label: current, value: current }]
    },
    // A new Lead's status: the first active plain (unflagged) status — the
    // same rule the API applies when a create omits status.
    defaultStatus (): string {
      const plain = this.activeStages.find(s => leadStageMeaning(s) === 'normal')
      return (plain ?? this.activeStages[0])?.name ?? 'New'
    },
    byName () {
      return (name: string) => this.stages.find(s => s.name === name)
    },
    // The flagged stages' configured names, else the seeded literal.
    qualifiedStageName (): string {
      return this.stages.find(s => s.is_qualified_stage)?.name ?? 'Qualified'
    },
    disqualifiedStageName (): string {
      return this.stages.find(s => s.is_disqualified_stage)?.name ?? 'Disqualified'
    },
    isQualifiedStage () {
      return (name: string) => name === this.qualifiedStageName
    },
    isDisqualifiedStage () {
      return (name: string) => name === this.disqualifiedStageName
    },
    isParkedStage () {
      return (name: string) => this.meaningOf(name) === 'parked'
    },
    // By name: 'normal' for a name with no row (e.g. a status since deleted).
    meaningOf () {
      return (name: string): LeadStageMeaning => leadStageMeaning(this.byName(name))
    },
  },
  actions: {
    async fetchAll () {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadStage[]>>('/admin/lead-stages')
      this.items = (Array.isArray(response.data.data) ? response.data.data : []).map(parseDates)
      return this.items
    },
    // For pages that only read the list: one request per page load, and a
    // failure just leaves the defaults in place.
    ensureLoaded () {
      if (this.items.length) return Promise.resolve(this.items)
      loading ??= this.fetchAll().catch(() => []).finally(() => { loading = null })
      return loading
    },
    async add (stage: LeadStageUpdatePayload): Promise<LeadStage> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<LeadStage>>('/admin/lead-stages', stage)
      const created = parseDates(response.data.data)
      // Claiming a flag clears it from every other stage server-side.
      await this.fetchAll()
      return created
    },
    async update (id: number, changes: LeadStageUpdatePayload): Promise<LeadStage> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<LeadStage>>(`/admin/lead-stages/${id}`, changes)
      const updated = parseDates(response.data.data)
      await this.fetchAll()
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/admin/lead-stages/${id}`)
      const stage = this.items.find(s => s.id === id)
      if (stage) stage.is_active = false
    },
  },
})
