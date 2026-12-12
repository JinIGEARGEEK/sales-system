import { describe, it, expect } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import LeadConvertCheckModal from '~/components/Crm/LeadConvertCheckModal.vue'

const LEAD = {
  id: 7, name: 'Pim', company_id: null, email: '', phone: '', line_id: '', source: 'Website', status: 'Contacted', notes: '',
  assigned_to: null, converted_deal_id: null, score: 0, classification: 'none', business_unit: null, business_unit_item: null, position: 1, created_at: new Date(),
} as unknown as Lead

const mount = (lead: Partial<Lead> = {}, extra: Record<string, unknown> = {}) =>
  mountSuspended(LeadConvertCheckModal, { props: { open: true, lead: { ...LEAD, ...lead }, canEdit: true, ...extra }, attachTo: document.body })

const row = (key: string) => document.querySelector(`[data-cy="lead-convert-check-${key}"]`)

// Before Convert to Deal: what the new Deal starts with, gaps flagged with a
// Fix that goes back to the Lead's field.
describe('CrmLeadConvertCheckModal', () => {
  it('flags a missing company, contact details and owner, each with a Fix', async () => {
    const modal = await mount()
    expect(row('company')?.getAttribute('data-state')).toBe('warning')
    expect(row('contact')?.getAttribute('data-state')).toBe('warning')
    expect(row('owner')?.getAttribute('data-state')).toBe('warning')
    expect(row('businessUnit')?.getAttribute('data-state')).toBe('optional')
    ;(document.querySelector('[data-cy="lead-convert-fix-owner"]') as HTMLElement).click()
    await nextTick()
    expect(modal.emitted('fix')).toEqual([['assigned_to']])
    modal.unmount()
  })

  it('reads ok once the Lead has what the Deal needs', async () => {
    const modal = await mount({ email: 'pim@example.com', assigned_to: 9 })
    expect(row('contact')?.getAttribute('data-state')).toBe('ok')
    expect(row('contact')?.textContent).toContain('pim@example.com')
    expect(row('owner')?.getAttribute('data-state')).toBe('ok')
    modal.unmount()
  })

  it('warns that unsaved edits won\'t reach the Deal', async () => {
    const modal = await mount({}, { dirty: true })
    expect(document.querySelector('[data-cy="lead-convert-unsaved"]')).not.toBeNull()
    modal.unmount()
  })

  it('no Fix for a read-only viewer', async () => {
    const modal = await mount({}, { canEdit: false })
    expect(document.querySelector('[data-cy^="lead-convert-fix-"]')).toBeNull()
    modal.unmount()
  })
})
