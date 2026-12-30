import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { apiResponse, makeDeal, makeQuote } from '../factories'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => params ? `${key} ${JSON.stringify(params)}` : key }),
}))

const OPEN = ['Lead', 'Qualified', 'Proposal Sent', 'Negotiation']
const PLAN = { logActivity: false, task: null, stage: null, expected_close_date: null }

describe('quoteSendStages', () => {
  it('offers only the open stages after the deal\'s own', () => {
    expect(quoteSendStages(OPEN, { stage: 'Qualified', status: 'open' })).toEqual(['Proposal Sent', 'Negotiation'])
    expect(quoteSendStages(OPEN, { stage: 'Negotiation', status: 'open' })).toEqual([])
  })

  it('never offers to move a closed deal, or one in an unknown stage', () => {
    expect(quoteSendStages(OPEN, { stage: 'Lead', status: 'lost' })).toEqual([])
    expect(quoteSendStages(OPEN, { stage: 'Gone' as DealStage, status: 'open' })).toEqual([])
  })
})

describe('quoteSendNeedsCloseDate', () => {
  it('asks when the target stage needs a date the deal doesn\'t have', () => {
    expect(quoteSendNeedsCloseDate(OPEN, { expected_close_date: null }, 'Proposal Sent')).toBe(true)
    expect(quoteSendNeedsCloseDate(OPEN, { expected_close_date: new Date() }, 'Proposal Sent')).toBe(false)
    expect(quoteSendNeedsCloseDate(OPEN, { expected_close_date: null }, 'Qualified')).toBe(false)
    expect(quoteSendNeedsCloseDate(OPEN, { expected_close_date: null }, null)).toBe(false)
  })
})

describe('useQuoteSend', () => {
  beforeEach(() => {
    useTasksStore().$reset()
    useActivitiesStore().$reset()
    useDealsStore().$reset()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('writes the message from the quote, and leaves out a total it doesn\'t know', () => {
    const { messageFor } = useQuoteSend()
    const priced = messageFor({ quote: makeQuote({ number: 'QT-1' }), deal: { title: 'Website' }, contactName: 'Ann', senderName: 'Bo Lee', validityDate: '2027-01-29' })
    expect(priced).toContain('greeting {"name":"Ann"}')
    expect(priced).toContain('"total":"฿100.00"')
    expect(priced).toContain('validUntil {"date":"29/01/2570"}')
    expect(priced.endsWith('Bo Lee')).toBe(true)

    const unread = messageFor({ quote: makeQuote({ id: 8, items: [] }), deal: { title: 'Website' } })
    expect(unread).toContain('greetingNoName')
    expect(unread).toContain('bodyNoTotal {"number":"#8"')
    expect(unread).not.toContain('validUntil')
  })

  it('runs every step of the plan, close date before the stage', async () => {
    const api = useNuxtApp().$api
    const calls: string[] = []
    vi.spyOn(api, 'post').mockImplementation(async (url) => {
      calls.push(`POST ${url}`)
      return apiResponse({ id: 1 }) as never
    })
    vi.spyOn(api, 'patch').mockImplementation(async (url) => {
      calls.push(`PATCH ${url}`)
      return apiResponse(makeDeal({ id: 5 })) as never
    })
    const done = await useQuoteSend().runPlan(makeQuote({ number: 'QT-1' }), makeDeal({ id: 5, assigned_to: 7 }), {
      logActivity: true,
      task: { title: 'Follow up', due_date: '2027-01-02' },
      stage: 'Proposal Sent',
      expected_close_date: '2027-02-01',
    }, 'Ann')
    expect(done).toEqual(['activity', 'task', 'stage'])
    expect(calls).toEqual(['POST /activities', 'POST /tasks', 'PATCH /deals/5', 'PATCH /deals/5/stage'])
    expect(api.post).toHaveBeenCalledWith('/tasks', expect.objectContaining({ related_type: 'deal', related_id: 5, assigned_to: 7, title: 'Follow up' }))
    expect(api.post).toHaveBeenCalledWith('/activities', expect.objectContaining({ type: 'note', related_type: 'deal', related_id: 5 }))
  })

  it('carries on after a step that failed', async () => {
    const api = useNuxtApp().$api
    vi.spyOn(api, 'post').mockRejectedValue(new Error('boom'))
    vi.spyOn(api, 'patch').mockResolvedValue(apiResponse(makeDeal()) as never)
    const done = await useQuoteSend().runPlan(makeQuote(), makeDeal(), { ...PLAN, logActivity: true, stage: 'Negotiation' })
    expect(done).toEqual(['stage'])
  })

  it('does nothing that was left unticked', async () => {
    const api = useNuxtApp().$api
    const post = vi.spyOn(api, 'post')
    const patch = vi.spyOn(api, 'patch')
    expect(await useQuoteSend().runPlan(makeQuote(), makeDeal(), PLAN)).toEqual([])
    expect(post).not.toHaveBeenCalled()
    expect(patch).not.toHaveBeenCalled()
  })

  it('downloads our PDF, or the uploaded file as it is', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: 'pdf' } as never)
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    // happy-dom would follow the download link and move the page.
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const { downloadPdf } = useQuoteSend()
    await downloadPdf(makeQuote({ id: 3, number: 'QT-3' }))
    expect(get).toHaveBeenLastCalledWith('/quotes/3/export-pdf', { responseType: 'blob' })
    await downloadPdf(makeQuote({ id: 4, file_name: 'ours.pdf', file_url: '/uploads/ours.pdf' }))
    expect(get).toHaveBeenLastCalledWith('/uploads/ours.pdf', expect.objectContaining({ responseType: 'blob' }))
  })
})
