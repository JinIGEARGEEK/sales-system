// The software-project sales flow: a Lead's or Deal's project brief, a Deal's
// estimate and the rate card behind it, change requests on a Won Deal, and
// case studies. Briefs and estimates belong to one page, so they're returned
// rather than cached; the lists are kept.
const replaceById = <T extends { id: number }>(items: T[], item: T): T[] =>
  (items.some(existing => existing.id === item.id) ? items.map(existing => (existing.id === item.id ? item : existing)) : [item, ...items])

// An endpoint that answers null while nothing has been written yet.
const orNull = <T extends { id: number }>(data: T | null): T | null => (data?.id ? data : null)

const briefPath = (entity: 'lead' | 'deal', id: number) => `/${entity}s/${id}/brief`

export const useScopingStore = defineStore('scoping', {
  state: () => ({
    roles: [] as EstimateRole[],
    rolesLoaded: false,
    changeRequests: [] as ChangeRequest[],
    caseStudies: [] as CaseStudy[],
  }),
  getters: {
    activeRoles: state => state.roles.filter(role => role.is_active),
    changeRequestsFor: state => (dealId: number) => state.changeRequests.filter(request => request.deal_id === dealId),
  },
  actions: {
    async fetchBrief (entity: 'lead' | 'deal', id: number): Promise<ProjectBrief | null> {
      const { $api } = useNuxtApp()
      return orNull((await $api.get<ApiResponse<ProjectBrief | null>>(briefPath(entity, id), { skipErrorRedirect: true })).data.data)
    },
    // Only the keys sent change; the first save creates the brief.
    async saveBrief (entity: 'lead' | 'deal', id: number, changes: Partial<ProjectBriefPayload>): Promise<ProjectBrief> {
      const { $api } = useNuxtApp()
      return (await $api.put<ApiResponse<ProjectBrief>>(briefPath(entity, id), changes)).data.data
    },

    async fetchRoles (): Promise<EstimateRole[]> {
      const { $api } = useNuxtApp()
      this.roles = (await $api.get<ApiResponse<EstimateRole[]>>('/estimate-roles', { skipErrorRedirect: true })).data.data
      this.rolesLoaded = true
      return this.roles
    },
    async addRole (payload: EstimateRolePayload): Promise<EstimateRole> {
      const { $api } = useNuxtApp()
      const created = (await $api.post<ApiResponse<EstimateRole>>('/estimate-roles', payload)).data.data
      this.roles = [...this.roles, created]
      return created
    },
    async patchRole (id: number, changes: Partial<EstimateRolePayload>): Promise<EstimateRole> {
      const { $api } = useNuxtApp()
      const updated = (await $api.patch<ApiResponse<EstimateRole>>(`/estimate-roles/${id}`, changes)).data.data
      this.roles = replaceById(this.roles, updated)
      return updated
    },

    async fetchEstimate (dealId: number): Promise<Estimate | null> {
      const { $api } = useNuxtApp()
      return orNull((await $api.get<ApiResponse<Estimate | null>>(`/deals/${dealId}/estimate`, { skipErrorRedirect: true })).data.data)
    },
    // Replaces the whole estimate.
    async saveEstimate (dealId: number, payload: EstimatePayload): Promise<Estimate> {
      const { $api } = useNuxtApp()
      return (await $api.put<ApiResponse<Estimate>>(`/deals/${dealId}/estimate`, payload)).data.data
    },

    async fetchChangeRequests (dealId: number): Promise<ChangeRequest[]> {
      const { $api } = useNuxtApp()
      const list = (await $api.get<ApiResponse<ChangeRequest[]>>(`/deals/${dealId}/change-requests`, { skipErrorRedirect: true })).data.data
      this.changeRequests = [...this.changeRequests.filter(request => request.deal_id !== dealId), ...list]
      return list
    },
    async addChangeRequest (dealId: number, payload: ChangeRequestPayload): Promise<ChangeRequest> {
      const { $api } = useNuxtApp()
      const created = (await $api.post<ApiResponse<ChangeRequest>>(`/deals/${dealId}/change-requests`, payload)).data.data
      this.changeRequests = replaceById(this.changeRequests, created)
      return created
    },
    async patchChangeRequest (id: number, changes: Partial<ChangeRequestPayload> & { status?: ChangeRequestStatus }): Promise<ChangeRequest> {
      const { $api } = useNuxtApp()
      const updated = (await $api.patch<ApiResponse<ChangeRequest>>(`/change-requests/${id}`, changes)).data.data
      this.changeRequests = replaceById(this.changeRequests, updated)
      return updated
    },
    async approveChangeRequest (id: number, approval: ChangeRequestApproval): Promise<ChangeRequest> {
      const { $api } = useNuxtApp()
      const updated = (await $api.post<ApiResponse<ChangeRequest>>(`/change-requests/${id}/approve`, approval)).data.data
      this.changeRequests = replaceById(this.changeRequests, updated)
      return updated
    },
    async cancelChangeRequest (id: number, reason: string): Promise<ChangeRequest> {
      const { $api } = useNuxtApp()
      const updated = (await $api.post<ApiResponse<ChangeRequest>>(`/change-requests/${id}/cancel`, { reason })).data.data
      this.changeRequests = replaceById(this.changeRequests, updated)
      return updated
    },
    async removeChangeRequest (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/change-requests/${id}`)
      this.changeRequests = this.changeRequests.filter(request => request.id !== id)
    },

    async fetchCaseStudies (): Promise<CaseStudy[]> {
      const { $api } = useNuxtApp()
      this.caseStudies = (await $api.get<ApiResponse<CaseStudy[]>>('/case-studies')).data.data
      return this.caseStudies
    },
    async fetchCaseStudiesForDeal (dealId: number): Promise<CaseStudyMatch[]> {
      const { $api } = useNuxtApp()
      return (await $api.get<ApiResponse<CaseStudyMatch[]>>(`/deals/${dealId}/case-studies`, { skipErrorRedirect: true })).data.data
    },
    async addCaseStudy (payload: CaseStudyPayload): Promise<CaseStudy> {
      const { $api } = useNuxtApp()
      const created = (await $api.post<ApiResponse<CaseStudy>>('/case-studies', payload)).data.data
      this.caseStudies = replaceById(this.caseStudies, created)
      return created
    },
    async patchCaseStudy (id: number, changes: Partial<CaseStudyPayload>): Promise<CaseStudy> {
      const { $api } = useNuxtApp()
      const updated = (await $api.patch<ApiResponse<CaseStudy>>(`/case-studies/${id}`, changes)).data.data
      this.caseStudies = replaceById(this.caseStudies, updated)
      return updated
    },
    async removeCaseStudy (id: number): Promise<void> {
      const { $api } = useNuxtApp()
      await $api.delete(`/case-studies/${id}`)
      this.caseStudies = this.caseStudies.filter(study => study.id !== id)
    },
  },
})
