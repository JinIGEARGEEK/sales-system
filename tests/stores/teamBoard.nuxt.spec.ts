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
    mockApi.patch.mockResolvedValueOnce(apiResponse(wire({ id: 1, assigned_to: null, due_date: null, title: 'Renamed' })))

    await store.patch(1, { title: 'Renamed', assigned_to: null })

    expect(mockApi.patch).toHaveBeenCalledWith('/team-board/cards/1', { title: 'Renamed', assigned_to: null })
    expect(store.items.map(card => card.title)).toEqual(['Renamed', 'Order new name cards'])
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
})
