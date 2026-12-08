// Whether a list page's filter bar (CrmFilterBar) is shown or hidden behind
// its "Filters" toggle (CrmFilterToggle), so the table gets the room. A
// per-viewer preference remembered per page in localStorage, like the
// sidebar's collapsed groups (useCollapsedNavGroups): shown until hidden.
// Reads and writes are try/catch-guarded for the same reason as there.
const STORAGE_KEY = 'filter-bars-hidden'

const readHidden = (): string[] => {
  if (!import.meta.client) return []
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === 'string') : []
  } catch {
    return []
  }
}

export const useFilterBarVisibility = (pageKey: string) => {
  const open = ref(!readHidden().includes(pageKey))

  const toggle = () => {
    open.value = !open.value
    if (!import.meta.client) return
    try {
      const hidden = new Set(readHidden())
      if (open.value) hidden.delete(pageKey)
      else hidden.add(pageKey)
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...hidden]))
    } catch {
      // Storage off or full: the toggle still works for this visit.
    }
  }

  return { open, toggle }
}
