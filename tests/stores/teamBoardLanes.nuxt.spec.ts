import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { AxiosError } from 'axios'
import { apiResponse, makeTeamBoardLane } from '../factories'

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

const wire = (overrides: Record<string, unknown> = {}) => ({
  ...makeTeamBoardLane(),
  created_at: '2026-12-01T03:00:00Z',
  updated_at: '2026-12-01T03:00:00Z',
  ...overrides,
})

describe('stores/teamBoardLanes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useTeamBoardLanesStore().$reset()
  })

  it('falls back to the seeded four lanes until the list loads', () => {
    const store = useTeamBoardLanesStore()
    expect(store.activeLanes.map(lane => lane.key)).toEqual(['todo', 'in_progress', 'review', 'done'])
    expect(store.isDone('done')).toBe(true)
    expect(store.isDone('todo')).toBe(false)
    expect(store.defaultKey).toBe('todo')
  })

  it('fetchAll parses dates; include_inactive is sent only on request', async () => {
    const store = useTeamBoardLanesStore()
    mockApi.get.mockResolvedValueOnce(apiResponse([wire()]))
    await store.fetchAll()
    expect(mockApi.get).toHaveBeenLastCalledWith('/team-board/lanes', { params: undefined })
    expect(store.items[0]?.created_at).toBeInstanceOf(Date)

    mockApi.get.mockResolvedValueOnce(apiResponse([wire()]))
    await store.fetchAll(true)
    expect(mockApi.get).toHaveBeenLastCalledWith('/team-board/lanes', { params: { include_inactive: true } })
  })

  it('reads columns, done lanes, colours and the default lane from the loaded lanes', async () => {
    const store = useTeamBoardLanesStore()
    mockApi.get.mockResolvedValueOnce(apiResponse([
      wire({ id: 3, key: 'shipped', name: 'Shipped', sort_order: 3, is_done: true, color: '#00C875' }),
      wire({ id: 1, key: 'ideas', name: 'Ideas', sort_order: 1, color: '#5B5FE9' }),
      wire({ id: 2, key: 'old', name: 'Old', sort_order: 2, is_active: false }),
    ]))
    await store.fetchAll(true)

    expect(store.activeLanes.map(lane => lane.key)).toEqual(['ideas', 'shipped'])
    expect(store.isDone('shipped')).toBe(true)
    expect(store.isDone('done')).toBe(false)
    expect(store.defaultKey).toBe('ideas')
    expect(store.laneColors).toEqual({ ideas: '#5B5FE9', shipped: '#00C875' })
    expect(store.byKey('old')?.is_active).toBe(false)
  })

  it('ensureLoaded fetches once and keeps the seeded lanes when the request fails', async () => {
    const store = useTeamBoardLanesStore()
    mockApi.get.mockRejectedValueOnce(new Error('offline'))
    await store.ensureLoaded()
    expect(store.items).toEqual([])
    expect(store.activeLanes).toHaveLength(4)
  })

  it('add posts the lane, update PUTs the whole record, remove deletes; each re-reads the list', async () => {
    const store = useTeamBoardLanesStore()
    mockApi.post.mockResolvedValueOnce(apiResponse(wire({ id: 9, name: 'Blocked' })))
    mockApi.get.mockResolvedValue(apiResponse([wire({ id: 9, name: 'Blocked' })]))
    await store.add({ name: 'Blocked', color: '#E2445C' })
    expect(mockApi.post).toHaveBeenCalledWith('/admin/team-board-lanes', { name: 'Blocked', color: '#E2445C' })
    expect(mockApi.get).toHaveBeenCalledWith('/team-board/lanes', { params: { include_inactive: true } })

    mockApi.put.mockResolvedValueOnce(apiResponse(wire({ id: 9, name: 'Waiting' })))
    await store.update(9, { name: 'Waiting', description: '', color: '#E2445C', is_done: false, is_active: true, sort_order: 2 })
    expect(mockApi.put).toHaveBeenCalledWith('/admin/team-board-lanes/9', { name: 'Waiting', description: '', color: '#E2445C', is_done: false, is_active: true, sort_order: 2 })

    mockApi.delete.mockResolvedValueOnce({})
    await store.remove(9)
    expect(mockApi.delete).toHaveBeenCalledWith('/admin/team-board-lanes/9')
  })

  it('a LANE_NOT_EMPTY refusal rejects with the API error code', async () => {
    const store = useTeamBoardLanesStore()
    const err = new AxiosError('conflict', '409', undefined, undefined, { status: 409, data: { error: { code: 'LANE_NOT_EMPTY', message: 'Lane has cards' } } } as never)
    mockApi.delete.mockRejectedValueOnce(err)
    await expect(store.remove(1)).rejects.toBe(err)
    expect(getApiErrorCode(err)).toBe('LANE_NOT_EMPTY')
  })
})
