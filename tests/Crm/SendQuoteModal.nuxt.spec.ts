import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { apiResponse, makeDeal, makeQuote } from '../factories'
import SendQuoteModal from '~/components/Crm/SendQuoteModal.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

const q = (cy: string) => document.querySelector(`[data-cy="${cy}"]`)
const stage = (id: number, name: string, over: Partial<PipelineStage> = {}) =>
  ({ id, name, sort_order: id, is_active: true, is_won_stage: false, is_lost_stage: false, ...over }) as PipelineStage

const open = async (save: (payload: { validity_date: string }) => Promise<Quote | null>, over: { deal?: Partial<Deal>, quote?: Partial<Quote> } = {}) => {
  const modal = await mountSuspended(SendQuoteModal, {
    props: {
      open: false,
      quote: makeQuote({ id: 3, number: 'QT-3', ...over.quote }),
      deal: makeDeal({ id: 5, stage: 'Qualified', expected_close_date: new Date(), ...over.deal }),
      contact: { name: 'Ann', email: 'ann@example.com', phone: '', line_id: 'ann.line' },
      save,
    },
    attachTo: document.body,
  })
  await modal.setProps({ open: true })
  await flushPromises()
  return modal
}
const confirm = async () => {
  ;(q('send-quote-confirm') as HTMLElement).click()
  await flushPromises()
  await flushPromises()
}

describe('CrmSendQuoteModal', () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  beforeEach(() => {
    writeText.mockClear()
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(writeText)
    // happy-dom would follow the download link and move the page.
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    usePipelineStagesStore().items = [
      stage(1, 'Lead'), stage(2, 'Qualified'), stage(3, 'Proposal Sent'), stage(4, 'Negotiation'),
      stage(5, 'Won', { is_won_stage: true }), stage(6, 'Lost', { is_lost_stage: true }),
    ]
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: 'pdf' } as never)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fills in a validity date when there is none, or it has passed', async () => {
    const { toDateInputValue } = useFormatter()
    const inThirtyDays = toDateInputValue(addDays(new Date(), 30))
    const save = vi.fn().mockResolvedValue(null)
    const none = await open(save)
    await confirm()
    expect(save).toHaveBeenLastCalledWith({ validity_date: inThirtyDays })
    none.unmount()
    const passed = await open(save, { quote: { validity_date: new Date('2020-01-01') } })
    await confirm()
    expect(save).toHaveBeenLastCalledWith({ validity_date: inThirtyDays })
    passed.unmount()
  })

  it('saves, then downloads, logs, adds the task, moves the stage, and shows the message', async () => {
    const api = useNuxtApp().$api
    const post = vi.spyOn(api, 'post').mockResolvedValue(apiResponse({ id: 1 }) as never)
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(apiResponse(makeDeal({ id: 5 })) as never)
    const modal = await open(async () => makeQuote({ id: 3, number: 'QT-3', status: 'sent' }))
    await confirm()
    expect(writeText).toHaveBeenCalledTimes(1)
    expect(api.get).toHaveBeenCalledWith('/quotes/3/export-pdf', { responseType: 'blob' })
    expect(post.mock.calls.map(([url]) => url)).toEqual(['/activities', '/tasks'])
    expect(patch).toHaveBeenCalledWith('/deals/5/stage', expect.objectContaining({ stage: 'Proposal Sent' }))
    expect(q('send-quote-sent')).not.toBeNull()
    expect(q('send-quote-copy-state')?.textContent).toContain('crm.quotes.send.copied')
    expect(q('send-quote-line')?.getAttribute('href')).toContain('line.me')
    expect(q('send-quote-email')?.getAttribute('href')).toContain('mailto:ann@example.com?subject=')
    // Nothing left to lose: closing asks nothing.
    ;(q('send-quote-close') as HTMLElement).click()
    await flushPromises()
    expect(modal.emitted('update:open')).toEqual([[false]])
    modal.unmount()
  })

  it('does nothing else when the save failed, and keeps the dialog as it is', async () => {
    const post = vi.spyOn(useNuxtApp().$api, 'post')
    const modal = await open(async () => null)
    await confirm()
    expect(post).not.toHaveBeenCalled()
    expect(q('send-quote-sent')).toBeNull()
    expect(q('send-quote-confirm')).not.toBeNull()
    modal.unmount()
  })

  it('rewrites the message for a contact that loads late, without calling that an unsaved change', async () => {
    const modal = await open(async () => null)
    const message = () => (document.querySelector('textarea[data-cy="send-quote-message"]') as HTMLTextAreaElement).value
    await modal.setProps({ contact: null })
    await flushPromises()
    expect(message()).toContain('greetingNoName')
    await modal.setProps({ contact: { name: 'Bo', email: '', phone: '', line_id: '' } })
    await flushPromises()
    expect(message()).not.toContain('greetingNoName')
    ;(q('send-quote-cancel') as HTMLElement).click()
    await flushPromises()
    expect(modal.emitted('update:open')).toEqual([[false]])
    modal.unmount()
  })

  it('asks for a close date when the next stage needs one, and won\'t send without it', async () => {
    const save = vi.fn().mockResolvedValue(null)
    const modal = await open(save, { deal: { expected_close_date: null } })
    expect(q('send-quote-close-date')).not.toBeNull()
    await confirm()
    expect(save).not.toHaveBeenCalled()
    modal.unmount()
  })
})
