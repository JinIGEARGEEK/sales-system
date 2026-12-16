import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse, makeTeamBoardCard } from '../factories'

const mockApi = {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
}
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

// An API card as it arrives on the wire: dates are strings, due_date may carry
// a time part.
const wire = (overrides: Record<string, unknown> = {}) => ({
  ...makeTeamBoardCard(),
  created_at: '2026-12-01T03:00:00Z',
  updated_at: '2026-12-01T03:00:00Z',
  completed_at: null,
  ...overrides,
})

describe('stores/teamBoard', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useTeamBoardStore().$reset()
  })

  it('fetchAll parses dates, keeps due_date a date-only string and leaves items alone', async () => {
    mockApi.get.mockResolvedValueOnce(apiResponse([wire({ due_date: '2026-12-20T00:00:00Z', status: 'done', completed_at: '2026-12-10T05:00:00Z' })]))

    const store = useTeamBoardStore()
    const cards = await store.fetchAll({ q: 'cards' })

    expect(mockApi.get).toHaveBeenCalledWith('/team-board/cards', { params: { q: 'cards', page: 1, per_page: 500 } })
    expect(cards[0]?.due_date).toBe('2026-12-20')
    expect(cards[0]?.created_at).toBeInstanceOf(Date)
    expect(cards[0]?.completed_at).toBeInstanceOf(Date)
    expect(store.items).toEqual([])
  })

  it('fetchAll follows every page', async () => {
    mockApi.get
      .mockResolvedValueOnce(apiResponse([wire({ id: 1 })], { page: 1, total_page: 2 }))
      .mockResolvedValueOnce(apiResponse([wire({ id: 2 })], { page: 2, total_page: 2 }))

    const cards = await useTeamBoardStore().fetchAll()

    expect(mockApi.get).toHaveBeenCalledTimes(2)
    expect(mockApi.get).toHaveBeenLastCalledWith('/team-board/cards', { params: { page: 2, per_page: 500 } })
    expect(cards.map(card => card.id)).toEqual([1, 2])
  })

  it('add posts the payload and appends the saved card', async () => {
    mockApi.post.mockResolvedValueOnce(apiResponse(wire({ id: 9, title: 'Book the venue' })))

    const store = useTeamBoardStore()
    const created = await store.add({ title: 'Book the venue', status: 'todo' })

    expect(mockApi.post).toHaveBeenCalledWith('/team-board/cards', { title: 'Book the venue', status: 'todo' })
    expect(created.id).toBe(9)
    expect(store.items.map(card => card.id)).toEqual([9])
  })

  it('patch sends only the changed keys and replaces the card in place', async () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1 }), makeTeamBoardCard({ id: 2 })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(wire({ id: 1, assignee_ids: [], due_date: null, title: 'Renamed' })))

    await store.patch(1, { title: 'Renamed', assignee_ids: [] })

    expect(mockApi.patch).toHaveBeenCalledWith('/team-board/cards/1', { title: 'Renamed', assignee_ids: [] })
    expect(store.items.map(card => card.title)).toEqual(['Renamed', 'Order new name cards'])
  })

  it('add and patch send assignee_ids; a card without the key parses to []', async () => {
    const store = useTeamBoardStore()
    mockApi.post.mockResolvedValueOnce(apiResponse(wire({ id: 9, assignee_ids: [2, 3] })))
    const created = await store.add({ title: 'Book the venue', assignee_ids: [2, 3] })
    expect(mockApi.post).toHaveBeenCalledWith('/team-board/cards', { title: 'Book the venue', assignee_ids: [2, 3] })
    expect(created.assignee_ids).toEqual([2, 3])

    const { assignee_ids: _omitted, ...legacy } = wire({ id: 10 }) as Record<string, unknown>
    mockApi.patch.mockResolvedValueOnce(apiResponse(legacy))
    const patched = await store.patch(10, { assignee_ids: [] })
    expect(mockApi.patch).toHaveBeenLastCalledWith('/team-board/cards/10', { assignee_ids: [] })
    expect(patched.assignee_ids).toEqual([])
  })

  it('move sends the lane and the drop position, and reports a rebalanced lane', async () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1 })]
    mockApi.patch.mockResolvedValueOnce({ ...apiResponse(wire({ id: 1, status: 'review', position: 2.5 })), headers: { 'x-lane-rebalanced': 'true' } })

    const result = await store.move(1, 'review', 2.5)

    expect(mockApi.patch).toHaveBeenCalledWith('/team-board/cards/1/move', { status: 'review', position: 2.5 })
    expect(result.rebalanced).toBe(true)
    expect(store.items[0]?.status).toBe('review')
  })

  it('move leaves position out for a menu move (the API appends to the lane)', async () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1 })]
    mockApi.patch.mockResolvedValueOnce(apiResponse(wire({ id: 1, status: 'done' })))

    const result = await store.move(1, 'done')

    expect(mockApi.patch).toHaveBeenCalledWith('/team-board/cards/1/move', { status: 'done' })
    expect(result.rebalanced).toBe(false)
  })

  it('previewMove puts the card in its new lane at once and returns the card to restore', () => {
    const store = useTeamBoardStore()
    store.items = [
      makeTeamBoardCard({ id: 1, status: 'todo', position: 1 }),
      makeTeamBoardCard({ id: 2, status: 'review', position: 4 }),
    ]

    const before = store.previewMove(1, 'review', undefined)

    expect(store.items[0]).toMatchObject({ status: 'review', position: 5 })
    expect(before).toMatchObject({ status: 'todo', position: 1 })
    store.replace(before!)
    expect(store.items[0]).toMatchObject({ status: 'todo', position: 1 })
  })

  it('remove deletes the card and drops it from items', async () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1 }), makeTeamBoardCard({ id: 2 })]
    mockApi.delete.mockResolvedValueOnce({})

    await store.remove(1)

    expect(mockApi.delete).toHaveBeenCalledWith('/team-board/cards/1')
    expect(store.items.map(card => card.id)).toEqual([2])
  })

  it('fetchAll sends the filters and done_within_days, and defaults the new fields on an old card', async () => {
    const { labels: _l, checklist: _c, recurrence: _r, comment_count: _cc, attachment_count: _ac, ...legacy } = wire()
    mockApi.get.mockResolvedValueOnce(apiResponse([legacy, wire({ id: 2, labels: ['event'], checklist: [{ id: 'a', text: 'x', done: true }], recurrence: 'weekly', comment_count: 3 })]))

    const cards = await useTeamBoardStore().fetchAll({ label: 'event', due: 'overdue', done_within_days: 14 })

    expect(mockApi.get).toHaveBeenCalledWith('/team-board/cards', { params: { label: 'event', due: 'overdue', done_within_days: 14, page: 1, per_page: 500 } })
    expect(cards[0]).toMatchObject({ labels: [], checklist: [], recurrence: 'none', comment_count: 0, attachment_count: 0 })
    expect(cards[1]).toMatchObject({ labels: ['event'], recurrence: 'weekly', comment_count: 3 })
  })

  it('add and patch send labels, checklist and recurrence as given', async () => {
    const store = useTeamBoardStore()
    mockApi.post.mockResolvedValueOnce(apiResponse(wire({ id: 5 })))
    await store.add({ title: 'Weekly sync', labels: ['ops'], checklist: [{ text: 'agenda', done: false }], recurrence: 'weekly', due_date: '2026-12-20' })
    expect(mockApi.post).toHaveBeenCalledWith('/team-board/cards', { title: 'Weekly sync', labels: ['ops'], checklist: [{ text: 'agenda', done: false }], recurrence: 'weekly', due_date: '2026-12-20' })

    mockApi.patch.mockResolvedValueOnce(apiResponse(wire({ id: 5, labels: [] })))
    await store.patch(5, { labels: [] })
    expect(mockApi.patch).toHaveBeenCalledWith('/team-board/cards/5', { labels: [] })
  })

  it('fetchLabels returns the label list', async () => {
    mockApi.get.mockResolvedValueOnce({ data: { data: ['event', 'ops'] } })
    expect(await useTeamBoardStore().fetchLabels()).toEqual(['event', 'ops'])
    expect(mockApi.get).toHaveBeenCalledWith('/team-board/labels')
  })

  it('comments: fetch parses dates, post sends mentions and bumps the card count, delete lowers it', async () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1, comment_count: 1 })]
    const raw = { id: 10, card_id: 1, body: 'Hi @Ann', author_id: 2, mentioned_user_ids: [4], created_at: '2026-12-02T03:00:00Z', updated_at: '2026-12-02T03:00:00Z' }

    mockApi.get.mockResolvedValueOnce(apiResponse([raw]))
    const list = await store.fetchComments(1)
    expect(mockApi.get).toHaveBeenCalledWith('/team-board/cards/1/comments', { params: { per_page: 200 } })
    expect(list[0]?.created_at).toBeInstanceOf(Date)

    mockApi.post.mockResolvedValueOnce(apiResponse(raw))
    await store.addComment(1, 'Hi @Ann', [4])
    expect(mockApi.post).toHaveBeenCalledWith('/team-board/cards/1/comments', { body: 'Hi @Ann', mentioned_user_ids: [4] })
    expect(store.items[0]?.comment_count).toBe(2)

    mockApi.post.mockResolvedValueOnce(apiResponse(raw))
    await store.addComment(1, 'Plain', [])
    expect(mockApi.post).toHaveBeenLastCalledWith('/team-board/cards/1/comments', { body: 'Plain' })

    mockApi.put.mockResolvedValueOnce(apiResponse({ ...raw, body: 'Edited' }))
    const edited = await store.updateComment(10, 'Edited', [])
    expect(mockApi.put).toHaveBeenCalledWith('/team-board/comments/10', { body: 'Edited' })
    expect(edited.body).toBe('Edited')

    mockApi.delete.mockResolvedValueOnce({})
    await store.removeComment(1, 10)
    expect(mockApi.delete).toHaveBeenCalledWith('/team-board/comments/10')
    expect(store.items[0]?.comment_count).toBe(2)
  })

  it('fetchHistory returns the entries with parsed dates', async () => {
    mockApi.get.mockResolvedValueOnce(apiResponse([
      { id: 1, action: 'moved', user_id: 2, user_name: 'Ann Lee', details: { from: 'todo', to: 'done' }, created_at: '2026-12-02T03:00:00Z' },
      { id: 2, action: 'created', user_id: null, user_name: '', details: null, created_at: '2026-12-01T03:00:00Z' },
    ]))
    const entries = await useTeamBoardStore().fetchHistory(7)
    expect(mockApi.get).toHaveBeenCalledWith('/team-board/cards/7/history', { params: { per_page: 200 } })
    expect(entries[0]?.details).toEqual({ from: 'todo', to: 'done' })
    expect(entries[0]?.created_at).toBeInstanceOf(Date)
    expect(entries[1]?.details).toBeNull()
  })

  it('adjustCount never goes below zero', () => {
    const store = useTeamBoardStore()
    store.items = [makeTeamBoardCard({ id: 1, attachment_count: 0 })]
    store.adjustCount(1, 'attachment_count', -1)
    expect(store.items[0]?.attachment_count).toBe(0)
  })

  it('trash: fetchTrash fills the trash list and restore removes the card from it', async () => {
    const store = useTeamBoardStore()
    mockApi.get.mockResolvedValueOnce(apiResponse([wire({ id: 8, deleted_at: '2026-12-10T03:00:00Z' })], { total: 1 }))
    await store.fetchTrash(1, 10, 'banner')
    expect(mockApi.get).toHaveBeenCalledWith('/team-board/cards/trash', { params: { page: 1, per_page: 10, search: 'banner' } })
    expect(store.trashItems[0]?.deleted_at).toBeInstanceOf(Date)
    expect(store.trashTotal).toBe(1)

    mockApi.post.mockResolvedValueOnce(apiResponse(wire({ id: 8 })))
    await store.restore(8)
    expect(mockApi.post).toHaveBeenCalledWith('/team-board/cards/8/restore')
    expect(store.trashItems).toEqual([])
  })
})
