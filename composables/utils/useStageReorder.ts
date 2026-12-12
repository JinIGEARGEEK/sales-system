import { useI18n } from 'vue-i18n'

// Drag-and-drop / keyboard ordering of an Admin stage list (CRM Settings:
// Pipeline Stages, Lead Statuses, Potential Customer Stages), instead of
// typing order numbers. The API has no reorder endpoint and no ordering
// rule of its own (Won/Lost/Disqualified-flagged rows may sit anywhere;
// the boards place them by their flags), so a move is one full-record
// PATCH per row whose sort_order changes.
export interface StageOrderRow {
  id: number
  sort_order: number
}

export interface StageOrderChange {
  id: number
  sort_order: number
}

// Board order: sort_order, then id (the API's own `sort_order ASC, id ASC`).
export const sortStageRows = <T extends StageOrderRow>(rows: readonly T[]): T[] =>
  [...rows].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)

// Moving the row at `from` to `to` in `rows` (already in board order): the
// new id order and the rows whose sort_order has to change. The existing
// sort_order values are kept as the slots (so a list numbered 10, 20, 30
// stays that way and only the rows between `from` and `to` move); a list
// with repeated values is renumbered 1..n.
export const stageReorderChanges = (rows: readonly StageOrderRow[], from: number, to: number): { order: number[], changes: StageOrderChange[] } => {
  const order = rows.map(r => r.id)
  if (from === to || from < 0 || to < 0 || from >= rows.length || to >= rows.length) return { order, changes: [] }
  const [moved] = order.splice(from, 1)
  order.splice(to, 0, moved!)
  const values = rows.map(r => r.sort_order)
  const increasing = values.every((value, i) => i === 0 || value > values[i - 1]!)
  const slots = increasing ? values : rows.map((_, i) => i + 1)
  const current = new Map(rows.map(r => [r.id, r.sort_order]))
  const changes = order
    .map((id, i) => ({ id, sort_order: slots[i]! }))
    .filter(change => current.get(change.id) !== change.sort_order)
  return { order, changes }
}

// The page side: rows in board order (the pending order while a move is
// saving, so the list doesn't jump as each PATCH lands), and `move`. A move
// shows at once; on a failed PATCH the rows already saved are put back (best
// effort), the list is re-read from the server and the error is toasted.
export const useStageReorder = <T extends StageOrderRow>(options: {
  items: () => readonly T[]
  // PATCH one row with its new sort_order (the whole record: the stores'
  // update payloads are full-record).
  save: (row: T, sortOrder: number) => Promise<unknown>
  // Re-read the list (after a failure).
  refresh: () => Promise<unknown>
  successMessage: () => string
}) => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const pendingOrder = ref<number[] | null>(null)
  const saving = ref(false)

  const rows = computed<T[]>(() => {
    const sorted = sortStageRows(options.items())
    if (!pendingOrder.value) return sorted
    const byId = new Map(sorted.map(row => [row.id, row]))
    const pending = pendingOrder.value.map(id => byId.get(id)).filter((row): row is T => Boolean(row))
    return [...pending, ...sorted.filter(row => !pendingOrder.value!.includes(row.id))]
  })

  const move = async (id: number, toIndex: number) => {
    if (saving.value) return
    const current = rows.value
    const from = current.findIndex(row => row.id === id)
    const to = Math.max(0, Math.min(current.length - 1, toIndex))
    const { order, changes } = stageReorderChanges(current, from, to)
    if (changes.length === 0) return
    const snapshot = new Map(current.map(row => [row.id, { ...row }]))
    pendingOrder.value = order
    saving.value = true
    const saved: StageOrderChange[] = []
    try {
      for (const change of changes) {
        await options.save(snapshot.get(change.id)!, change.sort_order)
        saved.push(change)
      }
      success(options.successMessage())
    } catch (err) {
      for (const change of saved) {
        const row = snapshot.get(change.id)!
        await options.save({ ...row }, row.sort_order).catch(() => {})
      }
      error(getApiErrorMessage(err, t('global.genericError')))
      await options.refresh().catch(() => {})
    } finally {
      pendingOrder.value = null
      saving.value = false
    }
  }

  // A new row's sort_order: after the last one.
  const nextSortOrder = computed(() => options.items().reduce((max, row) => Math.max(max, row.sort_order), 0) + 1)

  return { rows, move, saving, nextSortOrder }
}
