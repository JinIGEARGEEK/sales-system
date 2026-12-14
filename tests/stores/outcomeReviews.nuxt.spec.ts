import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'

const review = (id: number, created_at: string, over: Partial<OutcomeReview> = {}): OutcomeReview => ({
  ...emptyOutcomeReview('2026-12-14'),
  primary_reason: 'strong_proposal',
  summary: 'Good fit',
  id, entity_type: 'deal', entity_id: 42, result: 'won', deal_value: 1000,
  reviewed_by: 7, updated_by: 7, created_at, updated_at: created_at,
  ...over,
})
const note = (id: number, note_date: string): OutcomeNote => ({
  id, entity_type: 'lead', entity_id: 5, note_date, note_types: ['upsell'], content: 'More seats',
  created_by: 7, created_at: note_date, updated_at: note_date,
})

describe('useOutcomeReviewsStore', () => {
  beforeEach(() => setActivePinia(createPinia()))
  afterEach(() => vi.restoreAllMocks())

  it('fetches a record\'s reviews newest first and remembers it was fetched', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: { data: [review(1, '2026-11-01T00:00:00Z'), review(2, '2026-12-01T00:00:00Z')] } })
    const store = useOutcomeReviewsStore()
    expect(store.reviewsLoaded('deal', 42)).toBe(false)
    await store.fetchReviews('deal', 42)
    expect(get).toHaveBeenCalledWith('/deals/42/outcome-reviews')
    expect(store.reviewsFor('deal', 42).map(r => r.id)).toEqual([2, 1])
    expect(store.reviewsLoaded('deal', 42)).toBe(true)
  })

  it('creates with the result, updates in place', async () => {
    const store = useOutcomeReviewsStore()
    const created = review(3, '2026-12-14T00:00:00Z')
    const post = vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue({ data: { data: created } })
    const input = outcomeReviewInputOf(created)
    await store.createReview('deal', 42, 'won', input)
    expect(post).toHaveBeenCalledWith('/deals/42/outcome-reviews', { ...input, result: 'won' })

    const put = vi.spyOn(useNuxtApp().$api, 'put').mockResolvedValue({ data: { data: { ...created, summary: 'Edited' } } })
    await store.updateReview(created, { ...input, summary: 'Edited' })
    expect(put).toHaveBeenCalledWith('/outcome-reviews/3', { ...input, summary: 'Edited' })
    expect(store.reviewsFor('deal', 42)[0]?.summary).toBe('Edited')
  })

  it('keeps notes newest first through add, edit and delete', async () => {
    const store = useOutcomeReviewsStore()
    vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: { data: [note(1, '2026-12-01')] } })
    await store.fetchNotes('lead', 5)
    const post = vi.spyOn(useNuxtApp().$api, 'post').mockResolvedValue({ data: { data: note(2, '2026-12-10') } })
    await store.addNote('lead', 5, { note_date: '2026-12-10', note_types: ['upsell', 'follow_up'], content: 'More seats' })
    expect(post).toHaveBeenCalledWith('/leads/5/outcome-notes', { note_date: '2026-12-10', note_types: ['upsell', 'follow_up'], content: 'More seats' })
    expect(store.notesFor('lead', 5).map(n => n.id)).toEqual([2, 1])

    const del = vi.spyOn(useNuxtApp().$api, 'delete').mockResolvedValue({ data: {} })
    await store.removeNote(note(2, '2026-12-10'))
    expect(del).toHaveBeenCalledWith('/outcome-notes/2')
    expect(store.notesFor('lead', 5).map(n => n.id)).toEqual([1])
  })
})
