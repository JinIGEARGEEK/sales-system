import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

// stores/notifications.ts calls useNuxtApp().$api directly — same mocking
// approach as tests/stores/deals.nuxt.spec.ts.
const mockApi = {
  get: vi.fn(),
  patch: vi.fn(),
}
mockNuxtImport('useNuxtApp', original => (...args: unknown[]) => new Proxy(original(...args), {
  get: (nuxtApp, key) => (key === '$api' ? mockApi : Reflect.get(nuxtApp, key)),
}))

const raw = (id: number, overrides: Record<string, unknown> = {}) => ({
  id,
  kind: 'task_due',
  task_id: 10 + id,
  activity_id: null,
  actor_id: null,
  title: `Task ${id}`,
  body: '',
  read_at: null,
  created_at: '2026-12-02T03:00:00Z',
  related_type: 'deal',
  related_id: 7,
  related_name: 'Big deal',
  actor_name: '',
  task_status: 'pending',
  due_date: '2026-12-02T00:00:00Z',
  ...overrides,
})

const page = (rows: unknown[], pageNumber: number, totalPage: number) => ({
  data: { data: rows, page: pageNumber, per_page: 20, total: rows.length, total_page: totalPage },
})

describe('stores/notifications', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useNotificationsStore().$reset()
  })

  it('fetchUnreadCount reads the badge count, treating a malformed body as 0', async () => {
    const store = useNotificationsStore()
    mockApi.get.mockResolvedValueOnce({ data: { data: { count: 4 } } })
    expect(await store.fetchUnreadCount()).toBe(4)
    expect(mockApi.get).toHaveBeenCalledWith('/notifications/unread-count')

    mockApi.get.mockResolvedValueOnce({ data: { data: [] } })
    expect(await store.fetchUnreadCount()).toBe(0)
  })

  it('fetchPage(1) replaces the list with parsed dates; a later page appends without duplicates', async () => {
    const store = useNotificationsStore()
    store.items = [{ ...raw(99), read_at: null, created_at: new Date(), due_date: undefined } as unknown as InAppNotification]
    mockApi.get.mockResolvedValueOnce(page([raw(1), raw(2)], 1, 2))

    await store.fetchPage()

    expect(mockApi.get).toHaveBeenCalledWith('/notifications', { params: { page: 1, per_page: 20 } })
    expect(store.items.map(n => n.id)).toEqual([1, 2])
    expect(store.items[0]!.created_at).toBeInstanceOf(Date)
    expect(store.items[0]!.due_date).toBeInstanceOf(Date)
    expect(store.hasMore).toBe(true)

    mockApi.get.mockResolvedValueOnce(page([raw(2), raw(3)], 2, 2))
    await store.fetchPage(2)

    expect(store.items.map(n => n.id)).toEqual([1, 2, 3])
    expect(store.hasMore).toBe(false)
  })

  it('markRead patches one notification and lowers the count; an already-read one is left alone', async () => {
    const store = useNotificationsStore()
    mockApi.get.mockResolvedValueOnce(page([raw(1), raw(2, { read_at: '2026-12-02T04:00:00Z' })], 1, 1))
    await store.fetchPage()
    store.unreadCount = 1
    mockApi.patch.mockResolvedValueOnce({ data: { data: raw(1, { read_at: '2026-12-02T05:00:00Z' }) } })

    await store.markRead(1)
    await store.markRead(2)

    expect(mockApi.patch).toHaveBeenCalledTimes(1)
    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/1/read')
    expect(store.items[0]!.read_at).toBeInstanceOf(Date)
    expect(store.unreadCount).toBe(0)
  })

  it('markAllRead marks every loaded notification read and zeroes the badge', async () => {
    const store = useNotificationsStore()
    mockApi.get.mockResolvedValueOnce(page([raw(1), raw(2)], 1, 1))
    await store.fetchPage()
    store.unreadCount = 2
    mockApi.patch.mockResolvedValueOnce({ data: { data: { updated: 2 } } })

    await store.markAllRead()

    expect(mockApi.patch).toHaveBeenCalledWith('/notifications/read-all')
    expect(store.items.every(n => n.read_at instanceof Date)).toBe(true)
    expect(store.unreadCount).toBe(0)
  })

  it('a failed markAllRead leaves the state untouched', async () => {
    const store = useNotificationsStore()
    mockApi.get.mockResolvedValueOnce(page([raw(1)], 1, 1))
    await store.fetchPage()
    store.unreadCount = 1
    mockApi.patch.mockRejectedValueOnce(new Error('boom'))

    await expect(store.markAllRead()).rejects.toThrow('boom')

    expect(store.items[0]!.read_at).toBeNull()
    expect(store.unreadCount).toBe(1)
  })
})
