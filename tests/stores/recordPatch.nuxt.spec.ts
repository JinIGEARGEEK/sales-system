import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { apiResponse, makeDeal } from '../factories'

// patch() on the Lead, Prospect, Contact and Task stores (PATCH /:resource/:id,
// API 2026-12-12: only the keys sent change), and useWonDealGuard's guarded
// Deal patch. Deal and Company patch() are covered in their own store specs.
// Swap only useNuxtApp().$api for these spies (see tests/stores/deals.nuxt.spec.ts).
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

const notifyError = vi.fn()
mockNuxtImport('useNotify', () => () => ({ success: vi.fn(), error: notifyError, info: vi.fn(), warning: vi.fn() }))

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const conflict = (code: string) => Object.assign(new Error(code), {
  isAxiosError: true,
  response: { status: 409, data: { error: { code, message: code } } },
})

const created = '2026-01-01T00:00:00.000Z'

describe('patch() on the record stores', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useLeadsStore().$reset()
    useProspectsStore().$reset()
    useContactsStore().$reset()
    useTasksStore().$reset()
    useDealsStore().$reset()
  })

  it('leads: PATCHes only the given keys and replaces the loaded lead', async () => {
    const store = useLeadsStore()
    store.items = [{ id: 7, name: 'Pim', notes: 'old', assigned_to: 5, created_at: new Date(created) } as Lead]
    mockApi.patch.mockResolvedValueOnce(apiResponse({ id: 7, name: 'Pim', notes: 'old', assigned_to: null, created_at: created }))

    const result = await store.patch(7, { assigned_to: null })

    expect(mockApi.patch).toHaveBeenCalledWith('/leads/7', { assigned_to: null })
    expect(mockApi.put).not.toHaveBeenCalled()
    expect(result.created_at).toBeInstanceOf(Date)
    expect(store.items[0]).toMatchObject({ id: 7, assigned_to: null, notes: 'old' })
  })

  it('prospects: PATCHes only the given keys and replaces the loaded prospect', async () => {
    const store = useProspectsStore()
    store.items = [{ id: 8, name: 'Mali', tags: ['vip'], created_at: new Date(created) } as Prospect]
    mockApi.patch.mockResolvedValueOnce(apiResponse({ id: 8, name: 'Mali S.', tags: ['vip'], created_at: created }))

    await store.patch(8, { name: 'Mali S.' })

    expect(mockApi.patch).toHaveBeenCalledWith('/prospects/8', { name: 'Mali S.' })
    expect(store.items[0]).toMatchObject({ name: 'Mali S.', tags: ['vip'] })
  })

  it('contacts: PATCHes only the given keys and clears the other primaries like update()', async () => {
    const store = useContactsStore()
    store.items = [
      { id: 1, company_id: 3, name: 'Ann', is_primary: true, created_at: new Date(created) } as Contact,
      { id: 2, company_id: 3, name: 'Bob', is_primary: false, created_at: new Date(created) } as Contact,
    ]
    mockApi.patch.mockResolvedValueOnce(apiResponse({ id: 2, company_id: 3, name: 'Bob', is_primary: true, created_at: created }))

    await store.patch(2, { is_primary: true })

    expect(mockApi.patch).toHaveBeenCalledWith('/contacts/2', { is_primary: true })
    expect(store.items.map(c => [c.id, c.is_primary])).toEqual([[1, false], [2, true]])
  })

  it('tasks: patch sends just the new due date; update still sends the whole edit form', async () => {
    const store = useTasksStore()
    const due = new Date(2027, 0, 4, 12)
    store.items = [{ id: 1, title: 'Call', description: '', due_date: new Date(created), priority: 'medium', assigned_to: 5, created_at: new Date(created) } as Task]
    mockApi.patch.mockResolvedValueOnce(apiResponse({ id: 1, title: 'Call', description: '', due_date: due.toISOString(), priority: 'medium', assigned_to: 5, created_at: created }))

    await store.patch(1, { due_date: due })

    expect(mockApi.patch).toHaveBeenCalledWith('/tasks/1', { due_date: due })
    expect(store.items[0]?.due_date.getTime()).toBe(due.getTime())
    expect(store.items[0]?.title).toBe('Call')

    const form: TaskUpdatePayload = { title: 'Call back', description: '', due_date: due, priority: 'high', assigned_to: null }
    mockApi.patch.mockResolvedValueOnce(apiResponse({ id: 1, ...form, due_date: due.toISOString(), created_at: created }))
    await store.update(1, form)
    expect(mockApi.patch).toHaveBeenLastCalledWith('/tasks/1', form)
  })
})

describe('useWonDealGuard().patch', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useDealsStore().$reset()
  })

  it('a 409 REASON_REQUIRED asks for a reason and retries the same PATCH with ?reason=', async () => {
    const askReason = vi.fn().mockResolvedValue('Signed by mistake')
    const guard = useWonDealGuard({ askReason })
    mockApi.patch
      .mockRejectedValueOnce(conflict(REASON_REQUIRED))
      .mockResolvedValueOnce(apiResponse(makeDeal({ id: 4, stage: 'Negotiation', status: 'open' })))

    const result = await guard.patch(4, { stage: 'Negotiation', status: 'open' })

    expect(askReason).toHaveBeenCalledWith('unwin')
    expect(mockApi.patch).toHaveBeenNthCalledWith(1, '/deals/4', { stage: 'Negotiation', status: 'open' })
    expect(mockApi.patch).toHaveBeenNthCalledWith(2, '/deals/4', { stage: 'Negotiation', status: 'open' }, { params: { reason: 'Signed by mistake' } })
    expect(result?.status).toBe('open')
  })

  it('a 409 WON_DEAL_PROTECTED is explained and resolves null without a retry', async () => {
    const askReason = vi.fn()
    const guard = useWonDealGuard({ askReason })
    mockApi.patch.mockRejectedValueOnce(conflict(WON_DEAL_PROTECTED))

    await expect(guard.patch(4, { stage: 'Negotiation' })).resolves.toBeNull()

    expect(notifyError).toHaveBeenCalledWith('crm.deals.wonDeal.protected.unwin')
    expect(askReason).not.toHaveBeenCalled()
    expect(mockApi.patch).toHaveBeenCalledTimes(1)
  })

  it('a dismissed reason prompt resolves null; other errors are rethrown', async () => {
    const guard = useWonDealGuard({ askReason: vi.fn().mockResolvedValue(null) })
    mockApi.patch.mockRejectedValueOnce(conflict(REASON_REQUIRED))
    await expect(guard.patch(4, { stage: 'Lost' })).resolves.toBeNull()
    expect(mockApi.patch).toHaveBeenCalledTimes(1)

    const invalid = Object.assign(new Error('422'), { isAxiosError: true, response: { status: 422, data: { error: { code: 'VALIDATION_ERROR', fields: { value: ['synced_from_quote'] } } } } })
    mockApi.patch.mockRejectedValueOnce(invalid)
    await expect(guard.patch(4, { value: 1 })).rejects.toBe(invalid)
  })
})
