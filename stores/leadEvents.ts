// Signals recorded against a Lead (email opens, pricing-page visits, demo
// requests, …) — GET/POST /leads/:id/events, DELETE /leads/:id/events/:eventId.
// They feed event-based lead-scoring criteria; every write rescores the Lead
// server-side, so callers refetch the Lead afterwards.
export const useLeadEventsStore = defineStore('leadEvents', {
  state: () => ({
    byLead: {} as Record<number, LeadEvent[]>,
  }),
  getters: {
    forLead: state => (leadId: number): LeadEvent[] => state.byLead[leadId] ?? [],
  },
  actions: {
    async fetchForLead (leadId: number): Promise<LeadEvent[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<LeadEvent[]>>(`/leads/${leadId}/events`)
      this.byLead[leadId] = response.data.data
      return this.byLead[leadId]
    },
    async add (leadId: number, payload: { type: LeadEventType, occurred_at?: string, note?: string }): Promise<LeadEvent> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<LeadEvent>>(`/leads/${leadId}/events`, payload)
      const created = response.data.data
      this.byLead[leadId] = [created, ...(this.byLead[leadId] ?? [])]
        .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      return created
    },
    async remove (leadId: number, eventId: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/leads/${leadId}/events/${eventId}`)
      this.byLead[leadId] = (this.byLead[leadId] ?? []).filter(e => e.id !== eventId)
    },
  },
})
