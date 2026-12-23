import { describe, it, expect, beforeEach } from 'vitest'
import { useFilterBarVisibility } from '~/composables/utils/useFilterBarVisibility'

const STORAGE_KEY = 'filter-bars-hidden'
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')

describe('useFilterBarVisibility', () => {
  beforeEach(() => localStorage.removeItem(STORAGE_KEY))

  it('shows the bar until the viewer hides it', () => {
    expect(useFilterBarVisibility('leads').open.value).toBe(true)
  })

  it('remembers a hidden bar per page, and forgets it when shown again', () => {
    const leads = useFilterBarVisibility('leads')
    leads.toggle()
    expect(leads.open.value).toBe(false)
    expect(stored()).toEqual(['leads'])

    // Another page is unaffected; a fresh visit to Leads starts hidden.
    expect(useFilterBarVisibility('deals').open.value).toBe(true)
    expect(useFilterBarVisibility('leads').open.value).toBe(false)

    leads.toggle()
    expect(leads.open.value).toBe(true)
    expect(stored()).toEqual([])
  })

  it('hiddenByDefault: hidden until shown, remembered apart from the usual choice', () => {
    localStorage.removeItem('filter-bars-shown')
    const phone = useFilterBarVisibility('deals', { hiddenByDefault: true })
    expect(phone.open.value).toBe(false)
    phone.toggle()
    expect(phone.open.value).toBe(true)
    expect(useFilterBarVisibility('deals', { hiddenByDefault: true }).open.value).toBe(true)
    phone.toggle()
    expect(useFilterBarVisibility('deals', { hiddenByDefault: true }).open.value).toBe(false)
    expect(stored()).toBeNull()
    expect(useFilterBarVisibility('deals').open.value).toBe(true)
  })

  it('keeps other pages\' hidden bars when toggling one', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(['deals']))
    useFilterBarVisibility('leads').toggle()
    expect(stored()).toEqual(['deals', 'leads'])
  })

  it('ignores unreadable or malformed storage (shown)', () => {
    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(useFilterBarVisibility('leads').open.value).toBe(true)

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ leads: true }))
    expect(useFilterBarVisibility('leads').open.value).toBe(true)

    localStorage.setItem(STORAGE_KEY, JSON.stringify(['leads', 7, null]))
    expect(useFilterBarVisibility('leads').open.value).toBe(false)
  })

  it('still toggles for this visit when storage refuses the write', () => {
    const original = Storage.prototype.setItem
    Storage.prototype.setItem = () => { throw new Error('QuotaExceededError') }
    try {
      const bar = useFilterBarVisibility('leads')
      expect(() => bar.toggle()).not.toThrow()
      expect(bar.open.value).toBe(false)
    } finally {
      Storage.prototype.setItem = original
    }
  })
})
