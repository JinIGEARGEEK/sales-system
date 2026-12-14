import { describe, it, expect, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import OutcomeReviewSummary from '~/components/Crm/OutcomeReviewSummary.vue'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key), te: () => false }),
}))

const review = (over: Partial<OutcomeReview> = {}): OutcomeReview => ({
  ...emptyOutcomeReview('2026-12-01'),
  id: 5, entity_type: 'deal', entity_id: 31, result: 'lost', deal_value: 1000,
  primary_reason: 'price_too_high', summary: 'Over budget',
  reviewed_by: 1, updated_by: 1, created_at: '2026-12-01T03:00:00Z', updated_at: '2026-12-01T03:00:00Z',
  ...over,
})

const mount = (props: { review: OutcomeReview, canEdit: boolean }) => mountSuspended(OutcomeReviewSummary, { props })

describe('CrmOutcomeReviewSummary', () => {
  it('shows only the sections that say something, in the result\'s order', async () => {
    const wrapper = await mount({
      review: review({ went_well: 'Fast demo', competitor_name: 'Rival Co', competitor_selected: true }),
      canEdit: false,
    })
    const sections = wrapper.findAll('section').map(s => s.attributes('data-cy'))
    expect(sections).toEqual(['outcome-summary-competitor', 'outcome-summary-lessons'])
    expect(wrapper.find('[data-cy="outcome-summary-competitor"]').text()).toContain('crm.outcome.detail.competitorChosen')
    expect(wrapper.find('[data-cy="outcome-summary-nudge"]').exists()).toBe(false)
  })

  it('lists the empty sections for someone who can fill them in', async () => {
    const wrapper = await mount({ review: review({ went_well: 'Fast demo' }), canEdit: true })
    const nudge = wrapper.find('[data-cy="outcome-summary-nudge"]')
    expect(nudge.text()).toContain('crm.outcome.sections.competitor')
    expect(nudge.text()).toContain('crm.outcome.sections.factors')
    expect(nudge.text()).not.toContain('crm.outcome.sections.lessons')
    await wrapper.find('[data-cy="outcome-summary-add-detail"]').trigger('click')
    expect(wrapper.emitted('edit')).toHaveLength(1)
  })

  it('reads strengths before weak spots, and calls a won-against competitor beaten', async () => {
    const wrapper = await mount({
      review: review({ result: 'won', primary_reason: 'strong_proposal', competitor_name: 'Rival Co', factors: { pricing: 'poor', relationship: 'excellent', product_fit: 'good' } }),
      canEdit: false,
    })
    const factors = wrapper.findAll('[data-cy^="outcome-summary-factor-"]').map(b => b.attributes('data-cy'))
    expect(factors).toEqual(['outcome-summary-factor-relationship', 'outcome-summary-factor-product_fit', 'outcome-summary-factor-pricing'])
    expect(wrapper.find('[data-cy="outcome-summary-competitor"]').text()).toContain('crm.outcome.detail.competitorBeaten')
    expect(wrapper.find('[data-cy="outcome-summary-competitor"] h4').text()).toBe('crm.outcome.sections.competitorWon')
  })
})
