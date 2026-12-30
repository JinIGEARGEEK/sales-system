import { describe, it, expect, vi } from 'vitest'
import { h } from 'vue'
import { Form } from 'vee-validate'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import OutcomeReviewModal from '~/components/Crm/OutcomeReviewModal.vue'
import OutcomeReviewFields from '~/components/Crm/OutcomeReviewFields.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, te: () => false }),
}))

const q = (cy: string) => document.querySelector(`[data-cy="${cy}"]`)

const mountFields = (result: OutcomeResult, over: Partial<OutcomeReviewInput> = {}, collapsible = false, onUpdate?: (value: OutcomeReviewInput) => void) =>
  mountSuspended({
    setup: () => () => h(Form, null, () => h(OutcomeReviewFields, {
      'modelValue': { ...emptyOutcomeReview('2026-12-14'), ...over },
      result,
      collapsible,
      'onUpdate:modelValue': onUpdate,
    })),
  }, { attachTo: document.body })

describe('CrmOutcomeReviewModal', () => {
  it('titles the question by result and blocks Confirm until the required fields are filled', async () => {
    const modal = await mountSuspended(OutcomeReviewModal, {
      props: { result: 'lost', name: 'Acme deal', stage: 'Lost' },
      attrs: { open: true },
      attachTo: document.body,
    })
    expect(document.body.textContent).toContain('crm.outcome.modal.title.lost')
    ;(q('outcome-modal-confirm') as HTMLElement).click()
    await flushPromises()
    expect(modal.emitted('close')).toBeUndefined()
    ;(q('outcome-modal-cancel') as HTMLElement).click()
    await flushPromises()
    expect(modal.emitted('close')).toEqual([[]])
    modal.unmount()
  })

  it('offers a check-back reminder only for a loss over timing or budget', async () => {
    const modal = await mountSuspended(OutcomeReviewModal, {
      props: { result: 'lost', name: 'Acme deal', stage: 'Lost' },
      attrs: { open: true },
      attachTo: document.body,
    })
    const pick = async (reason: string) => {
      ;(q(`outcome-reason-${reason}`) as HTMLElement).click()
      await flushPromises()
    }
    await pick('price_too_high')
    expect(q('outcome-check-back')).toBeNull()
    await pick('budget_constraints')
    expect(q('outcome-check-back')).not.toBeNull()
    await pick('delivery_timeline')
    expect(q('outcome-check-back')).not.toBeNull()

    const summary = document.querySelector('textarea[data-cy="outcome-summary"]') as HTMLTextAreaElement
    summary.value = 'Next year'
    summary.dispatchEvent(new Event('input'))
    await flushPromises()
    ;(q('outcome-modal-confirm') as HTMLElement).click()
    await flushPromises()
    const { toDateInputValue } = useFormatter()
    expect(modal.emitted('close')).toEqual([[{
      review: expect.objectContaining({ primary_reason: 'delivery_timeline', summary: 'Next year' }),
      checkBackDate: toDateInputValue(addMonths(new Date(), 3)),
    }]])
    modal.unmount()
  })
})

describe('CrmOutcomeReviewFields', () => {
  it('asks for the competitor up front only when lost to one', async () => {
    const lostToCompetitor = await mountFields('lost', { primary_reason: 'competitor_pricing' })
    expect(q('outcome-competitor-name')).not.toBeNull()
    expect(q('outcome-competitor-name')?.closest('#outcome-more-detail')).toBeNull()
    lostToCompetitor.unmount()

    const lostOnPrice = await mountFields('lost', { primary_reason: 'price_too_high' })
    expect(q('outcome-competitor-name')?.closest('#outcome-more-detail')).not.toBeNull()
    lostOnPrice.unmount()
  })

  it('keeps the optional sections folded in the pop-up, open once something is filled', async () => {
    const blank = await mountFields('won', {}, true)
    expect((q('outcome-more-detail-toggle') as HTMLElement).getAttribute('aria-expanded')).toBe('false')
    blank.unmount()
    const withDetail = await mountFields('won', { went_well: 'Fast demo' }, true)
    expect((q('outcome-more-detail-toggle') as HTMLElement).getAttribute('aria-expanded')).toBe('true')
    withDetail.unmount()
  })

  it('leaves decision factors and competitor out for a Lead', async () => {
    const lead = await mountFields('qualified')
    expect(q('outcome-factors')).toBeNull()
    expect(q('outcome-competitor-name')).toBeNull()
    expect(q('outcome-decision-maker')).not.toBeNull()
    lead.unmount()
    const deal = await mountFields('won')
    expect(q('outcome-factors')).not.toBeNull()
    deal.unmount()
  })

  it('never offers the main reason again as an "other" reason', async () => {
    const fields = await mountFields('won', { primary_reason: 'strong_proposal' })
    const chips = [...document.querySelectorAll('[data-cy="outcome-other-reasons"] button')].map(b => b.textContent?.trim())
    // te() is false here, so labels read as their codes.
    expect(chips).not.toContain('strong_proposal')
    expect(chips).toContain('fast_response')
    fields.unmount()
  })

  it('picks the main reason with one tap, and only then asks what else played a part', async () => {
    const onUpdate = vi.fn()
    const blank = await mountFields('lost', {}, true, onUpdate)
    expect(q('outcome-other-reasons')).toBeNull()
    ;(q('outcome-reason-price_too_high') as HTMLElement).click()
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ primary_reason: 'price_too_high' }))
    blank.unmount()
    const picked = await mountFields('lost', { primary_reason: 'price_too_high' }, true)
    expect(q('outcome-reason-price_too_high')?.getAttribute('aria-pressed')).toBe('true')
    expect(q('outcome-other-reasons')).not.toBeNull()
    picked.unmount()
  })

  it('asks whether the customer chose the competitor only on a loss to someone unnamed', async () => {
    const won = await mountFields('won', { primary_reason: 'strong_proposal' })
    expect(q('outcome-competitor-selected')).toBeNull()
    won.unmount()
    const lostToThem = await mountFields('lost', { primary_reason: 'competitor_pricing' })
    expect(q('outcome-competitor-selected')).toBeNull()
    lostToThem.unmount()
    const lostOnPrice = await mountFields('lost', { primary_reason: 'price_too_high' })
    expect(q('outcome-competitor-selected')).not.toBeNull()
    lostOnPrice.unmount()
  })

  it('puts the competitor first on a loss and the lessons first on a win', async () => {
    const firstSection = () => document.querySelector('#outcome-more-detail fieldset')
    const lost = await mountFields('lost')
    expect(firstSection()?.getAttribute('data-cy')).toBe('outcome-competitor-section')
    lost.unmount()
    const won = await mountFields('won')
    expect(firstSection()?.querySelector('[data-cy="outcome-went-well"]')).not.toBeNull()
    won.unmount()
  })

  it('rates a factor with one tap, and a second tap clears it', async () => {
    const onUpdate = vi.fn()
    const blank = await mountFields('won', {}, false, onUpdate)
    ;(q('outcome-factor-pricing-poor') as HTMLElement).click()
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ factors: { pricing: 'poor' } }))
    blank.unmount()
    const rated = await mountFields('won', { factors: { pricing: 'poor', relationship: 'good' } }, false, onUpdate)
    expect(q('outcome-factor-pricing-poor')?.getAttribute('aria-pressed')).toBe('true')
    ;(q('outcome-factor-pricing-poor') as HTMLElement).click()
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ factors: { relationship: 'good' } }))
    rated.unmount()
  })

  it('counts the filled detail on the "Add more detail" toggle, leaving out other reasons', async () => {
    const fields = await mountFields('lost', { primary_reason: 'price_too_high', other_reasons: ['slow_response'], went_well: 'Demo', factors: { pricing: 'poor' } }, true)
    expect(q('outcome-more-detail-count')?.textContent).toContain('crm.outcome.modal.filled')
    fields.unmount()
    const none = await mountFields('lost', { primary_reason: 'price_too_high', other_reasons: ['slow_response'] }, true)
    expect(q('outcome-more-detail-count')).toBeNull()
    none.unmount()
  })
})
