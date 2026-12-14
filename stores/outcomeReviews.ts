// Deal Outcome Factors: a record's outcome reviews and post-closure notes.
// GET/POST /{deals|leads}/:id/outcome-reviews, PUT /outcome-reviews/:id,
// GET/POST /{deals|leads}/:id/outcome-notes, PUT/DELETE /outcome-notes/:id.
// A review that comes with a stage move is sent on the move itself
// (dealsStore.updateStage / leadsStore.updateStatus `outcome_review`); call
// fetchReviews afterwards if the Outcome tab is showing.
const keyOf = (entity: OutcomeEntity, id: number) => `${entity}:${id}`
const pathOf = (entity: OutcomeEntity, id: number) => `/${entity}s/${id}`

const newestReviewFirst = (a: OutcomeReview, b: OutcomeReview) =>
  b.created_at.localeCompare(a.created_at) || b.id - a.id
const newestNoteFirst = (a: OutcomeNote, b: OutcomeNote) =>
  b.note_date.localeCompare(a.note_date) || b.id - a.id

export const useOutcomeReviewsStore = defineStore('outcomeReviews', {
  state: () => ({
    reviews: {} as Record<string, OutcomeReview[]>,
    notes: {} as Record<string, OutcomeNote[]>,
  }),
  getters: {
    reviewsFor: state => (entity: OutcomeEntity, id: number): OutcomeReview[] => state.reviews[keyOf(entity, id)] ?? [],
    notesFor: state => (entity: OutcomeEntity, id: number): OutcomeNote[] => state.notes[keyOf(entity, id)] ?? [],
    // Whether the reviews were fetched at all (vs fetched and empty).
    reviewsLoaded: state => (entity: OutcomeEntity, id: number): boolean => keyOf(entity, id) in state.reviews,
  },
  actions: {
    async fetchReviews (entity: OutcomeEntity, id: number): Promise<OutcomeReview[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<OutcomeReview[]>>(`${pathOf(entity, id)}/outcome-reviews`)
      const reviews = [...response.data.data].sort(newestReviewFirst)
      this.reviews[keyOf(entity, id)] = reviews
      return reviews
    },
    async createReview (entity: OutcomeEntity, id: number, result: OutcomeResult, payload: OutcomeReviewInput): Promise<OutcomeReview> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<OutcomeReview>>(`${pathOf(entity, id)}/outcome-reviews`, { ...payload, result })
      const created = response.data.data
      this.reviews[keyOf(entity, id)] = [created, ...this.reviewsFor(entity, id)].sort(newestReviewFirst)
      return created
    },
    async updateReview (review: OutcomeReview, payload: OutcomeReviewInput): Promise<OutcomeReview> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<OutcomeReview>>(`/outcome-reviews/${review.id}`, payload)
      const updated = response.data.data
      const key = keyOf(review.entity_type, review.entity_id)
      this.reviews[key] = (this.reviews[key] ?? []).map(r => (r.id === updated.id ? updated : r))
      return updated
    },
    async fetchNotes (entity: OutcomeEntity, id: number): Promise<OutcomeNote[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<OutcomeNote[]>>(`${pathOf(entity, id)}/outcome-notes`)
      const notes = [...response.data.data].sort(newestNoteFirst)
      this.notes[keyOf(entity, id)] = notes
      return notes
    },
    async addNote (entity: OutcomeEntity, id: number, payload: OutcomeNoteInput): Promise<OutcomeNote> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<OutcomeNote>>(`${pathOf(entity, id)}/outcome-notes`, payload)
      const created = response.data.data
      this.notes[keyOf(entity, id)] = [created, ...this.notesFor(entity, id)].sort(newestNoteFirst)
      return created
    },
    async updateNote (note: OutcomeNote, payload: OutcomeNoteInput): Promise<OutcomeNote> {
      const { $api } = useNuxtApp()
      const response = await $api.put<ApiResponse<OutcomeNote>>(`/outcome-notes/${note.id}`, payload)
      const updated = response.data.data
      const key = keyOf(note.entity_type, note.entity_id)
      this.notes[key] = (this.notes[key] ?? []).map(n => (n.id === updated.id ? updated : n)).sort(newestNoteFirst)
      return updated
    },
    async removeNote (note: OutcomeNote) {
      const { $api } = useNuxtApp()
      await $api.delete(`/outcome-notes/${note.id}`)
      const key = keyOf(note.entity_type, note.entity_id)
      this.notes[key] = (this.notes[key] ?? []).filter(n => n.id !== note.id)
    },
  },
})
