// Real API-backed store. Wraps: create, list, update (title/description/due
// date/priority/assigned_to), toggle pending<->done, delete, and bulk
// mark-done/reassign.
const parseDates = (task: Task): Task => ({
  ...task,
  due_date: new Date(task.due_date),
  created_at: new Date(task.created_at),
})

// PATCH /tasks/:id replaces every editable field (TaskUpdatePayload), so an
// update() built from a loaded Task resends them all with just `changes`
// swapped in; same as fullCompanyUpdatePayload() in stores/companies.ts.
export const fullTaskUpdatePayload = (task: Task, changes: Partial<TaskUpdatePayload> = {}): TaskUpdatePayload => ({
  title: task.title,
  description: task.description,
  due_date: task.due_date,
  priority: task.priority,
  assigned_to: task.assigned_to,
  ...changes,
})

// In-flight fetchForRelated requests, keyed by related_type:related_id.
const relatedFetches = new Map<string, Promise<Task[]>>()

export const useTasksStore = defineStore('tasks', {
  state: () => ({
    items: [] as Task[],
  }),
  getters: {
    forRelated: state => (relatedType: TaskRelatedType, relatedId: number) => state.items
      .filter(task => task.related_type === relatedType && task.related_id === relatedId)
      .sort((a, b) => a.due_date.getTime() - b.due_date.getTime()),
  },
  actions: {
    // Server-paginated fetch (the all-tasks page's due-date groups, the
    // dashboard's widgets). Doesn't touch `items`, which only caches the
    // records whose Tasks tabs were opened (fetchForRelated).
    async fetchList (params?: Record<string, unknown>) {
      const { $api } = useNuxtApp()
      const response = await $api.get<ApiResponse<Task[]>>('/tasks', { params })
      return {
        items: response.data.data.map(parseDates),
        total: response.data.total,
        page: response.data.page,
        totalPage: response.data.total_page,
      }
    },
    // One record's tasks (GET /tasks?related_type=&related_id=), merged into
    // `items` so `forRelated` picks them up. For a detail page's Tasks tab,
    // which otherwise only shows whatever an earlier visit happened to cache.
    // Concurrent calls for the same record share one request (the Deal
    // page's overdue badge and its Tasks tab both ask on the same visit).
    fetchForRelated (relatedType: TaskRelatedType, relatedId: number): Promise<Task[]> {
      const key = `${relatedType}:${relatedId}`
      const pending = relatedFetches.get(key)
      if (pending) return pending
      const request = (async () => {
        const { $api } = useNuxtApp()
        const response = await $api.get<ApiResponse<Task[]>>('/tasks', {
          params: { related_type: relatedType, related_id: relatedId, per_page: 200, sort: 'due_date' },
        })
        const fetched = response.data.data.map(parseDates)
        this.items = [
          ...this.items.filter(task => !(task.related_type === relatedType && task.related_id === relatedId)),
          ...fetched,
        ]
        return fetched
      })().finally(() => relatedFetches.delete(key))
      relatedFetches.set(key, request)
      return request
    },
    async add (task: Omit<Task, 'id' | 'status' | 'created_at'>): Promise<Task> {
      const { $api } = useNuxtApp()
      const response = await $api.post<ApiResponse<Task>>('/tasks', task)
      const created = parseDates(response.data.data)
      this.items.push(created)
      return created
    },
    // The Task edit form: every editable field (TaskUpdatePayload).
    update (id: number, changes: TaskUpdatePayload): Promise<Task> {
      return this.patch(id, changes)
    },
    // PATCH /tasks/:id is a real partial update since the API's 2026-12-12
    // change: only the keys in `changes` change (assigned_to: null unassigns).
    // A reschedule or reassign sends just that key.
    async patch (id: number, changes: TaskPatchPayload): Promise<Task> {
      const { $api } = useNuxtApp()
      const response = await $api.patch<ApiResponse<Task>>(`/tasks/${id}`, changes)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(t => t.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    async remove (id: number) {
      const { $api } = useNuxtApp()
      await $api.delete(`/tasks/${id}`)
      this.items = this.items.filter(task => task.id !== id)
    },
    // outcome only applies when this call marks the task done (a campaign
    // follow-up's "How did it go?"); omitted = no body, as before.
    async toggleDone (id: number, outcome?: TaskOutcome): Promise<Task> {
      const { $api } = useNuxtApp()
      const url = `/tasks/${id}/toggle`
      const response = outcome
        ? await $api.patch<ApiResponse<Task>>(url, { outcome })
        : await $api.patch<ApiResponse<Task>>(url)
      const updated = parseDates(response.data.data)
      const index = this.items.findIndex(t => t.id === id)
      if (index !== -1) this.items[index] = updated
      return updated
    },
    // Bulk mark-done/reassign mirror stores/helpers.ts' createBulkResourceActions
    // pattern (update `items` locally instead of refetching) but are declared
    // directly here rather than spread from that helper, since Task has no
    // `tags` field and so doesn't fit that helper's generic constraint.
    async bulkMarkDone (ids: number[]) {
      const { $api } = useNuxtApp()
      await $api.patch('/tasks/bulk-mark-done', { ids })
      this.items.forEach((task) => {
        if (ids.includes(task.id)) task.status = 'done'
      })
    },
    async bulkReassign (ids: number[], assignedTo: number | null) {
      const { $api } = useNuxtApp()
      await $api.patch('/tasks/bulk-reassign', { ids, assigned_to: assignedTo })
      this.items.forEach((task) => {
        if (ids.includes(task.id)) task.assigned_to = assignedTo
      })
    },
  },
})
