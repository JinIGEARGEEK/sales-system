// Whether a list page's filter bar (CrmFilterBar) is shown or hidden behind
// its "Filters" toggle (CrmFilterToggle), so the table gets the room. A
// per-viewer preference remembered per page in localStorage, like the
// sidebar's collapsed groups (useCollapsedNavGroups): shown until hidden.
// Reads and writes are try/catch-guarded for the same reason as there.
// `hiddenByDefault` (the board pages on a phone) flips it: hidden until shown,
// remembered apart so a phone-sized visit never changes the desktop choice.
const HIDDEN_KEY = 'filter-bars-hidden'
const SHOWN_KEY = 'filter-bars-shown'

const readKeys = (storageKey: string): string[] => {
  if (!import.meta.client) return []
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : []
  } catch {
    return []
  }
}

export const useFilterBarVisibility = (pageKey: string, { hiddenByDefault = false }: { hiddenByDefault?: boolean } = {}) => {
  // The pages whose bar isn't in its default state.
  const storageKey = hiddenByDefault ? SHOWN_KEY : HIDDEN_KEY
  const open = ref(readKeys(storageKey).includes(pageKey) === hiddenByDefault)

  const toggle = () => {
    open.value = !open.value
    if (!import.meta.client) return
    try {
      const changed = new Set(readKeys(storageKey))
      if (open.value === hiddenByDefault) changed.add(pageKey)
      else changed.delete(pageKey)
      localStorage.setItem(storageKey, JSON.stringify([...changed]))
    } catch {
      // Storage off or full: the toggle still works for this visit.
    }
  }

  return { open, toggle }
}
