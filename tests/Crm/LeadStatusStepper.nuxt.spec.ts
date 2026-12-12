import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LeadStatusStepper from '~/components/Crm/LeadStatusStepper.vue'

const stage = (id: number, name: string, flags: Partial<LeadStage> = {}): LeadStage => ({
  id, name, sort_order: id, is_active: true, is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: false, created_at: new Date(0), ...flags,
})
const STAGES = [
  stage(1, 'New'),
  stage(2, 'Contacted'),
  stage(3, 'Qualified', { is_qualified_stage: true }),
  stage(4, 'Nurturing', { is_parked_stage: true }),
  stage(5, 'Disqualified', { is_disqualified_stage: true }),
]

describe('CrmLeadStatusStepper', () => {
  it('marks the current status and the working ones before it as passed', async () => {
    const stepper = await mountSuspended(LeadStatusStepper, { props: { stages: STAGES, current: 'Contacted' } })
    const current = stepper.find('[data-cy="lead-status-step-Contacted"]')
    expect(current.attributes('aria-current')).toBe('step')
    expect(current.attributes('disabled')).toBeDefined()
    expect(stepper.find('[data-cy="lead-status-step-New"]').html()).toContain('material-symbols:check')
  })

  it('emits the picked status', async () => {
    const stepper = await mountSuspended(LeadStatusStepper, { props: { stages: STAGES, current: 'New' } })
    await stepper.find('[data-cy="lead-status-step-Qualified"]').trigger('click')
    expect(stepper.emitted('select')).toEqual([['Qualified']])
  })

  it('a Disqualified Lead doesn\'t show the working statuses as passed', async () => {
    const stepper = await mountSuspended(LeadStatusStepper, { props: { stages: STAGES, current: 'Disqualified' } })
    expect(stepper.find('[data-cy="lead-status-step-New"]').html()).not.toContain('material-symbols:check')
  })

  it('disabled: no move, and the tooltip says why', async () => {
    const stepper = await mountSuspended(LeadStatusStepper, { props: { stages: STAGES, current: 'Qualified', disabled: true, disabledReason: 'Converted' } })
    const step = stepper.find('[data-cy="lead-status-step-New"]')
    expect(step.attributes('disabled')).toBeDefined()
    expect(step.attributes('title')).toBe('Converted')
  })
})
