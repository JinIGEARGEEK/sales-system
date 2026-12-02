// The signed-in user's in-app notifications — the top-bar bell
// (NotificationBell, api-system-spec.md §7.8): task due/overdue reminders
// and @mentions. Every endpoint acts on the caller's own rows only.
//
// Not the dashboard's Recent Alerts (stores/notificationLog.ts): those are
// workflow-rule firings with no recipient; these belong to one person and
// carry their own read state.

type RawInAppNotification = Omit<InAppNotification, 'read_at' | 'created_at' | 'due_date'> & {
  read_at: string | null
  created_at: string
  due_date?: string
}

const parseDates = (row: RawInAppNotification): InAppNotification => ({
  ...row,
  read_at: row.read_at ? new Date(row.read_at) : null,
  created_at: new Date(row.created_at),
  due_date: row.due_date ? new Date(row.due_date) : undefined,
})

// How many the bell's panel loads per page ("Load more" fetches the next).
const NOTIFICATIONS_PAGE_SIZE = 20

export const useNotificationsStore = defineStore('notifications', {
  state: () => ({
    items: [] as InAppNotification[],
    unreadCount: 0,
    total: 0,
    page: 0,
    totalPage: 0,
  }),
  getters: {
    hasMore: state => state.page < state.totalPage,
  },
  actions: {
    // The badge — polled, so failures are left to the caller (the bell
    // swallows them: a missed poll just keeps the last count).
    async fetchUnreadCount (): Promise<number> {
      const { $api } = useNuxtApp()
      const response = await $api.get<{ data: { count: number } }>('/notifications/unread-count')
      this.unreadCount = Number(response.data.data?.count) || 0
      return this.unreadCount
    },
    // Page 1 replaces the list; a later page appends ("Load more").
    async fetchPage (page = 1): Promise<InAppNotification[]> {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<RawInAppNotification[]>>('/notifications', {
        params: { page, per_page: NOTIFICATIONS_PAGE_SIZE },
      })
      const rows = response.data.data.map(parseDates)
      const known = new Set(page === 1 ? [] : this.items.map(n => n.id))
      this.items = page === 1 ? rows : [...this.items, ...rows.filter(n => !known.has(n.id))]
      this.page = response.data.page
      this.total = response.data.total
      this.totalPage = response.data.total_page
      return rows
    },
    async markRead (id: number) {
      const existing = this.items.find(n => n.id === id)
      if (existing?.read_at) return
      const { $api } = useNuxtApp()
      const response = await $api.patch<{ data: RawInAppNotification }>(`/notifications/${id}/read`)
      const updated = parseDates(response.data.data)
      this.items = this.items.map(n => (n.id === id ? updated : n))
      this.unreadCount = Math.max(0, this.unreadCount - 1)
    },
    async markAllRead () {
      const { $api } = useNuxtApp()
      await $api.patch('/notifications/read-all')
      const now = new Date()
      this.items = this.items.map(n => (n.read_at ? n : { ...n, read_at: now }))
      this.unreadCount = 0
    },
  },
})
