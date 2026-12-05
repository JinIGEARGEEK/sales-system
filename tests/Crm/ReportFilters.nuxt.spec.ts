import { describe, it, expect, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { defineComponent, h, inject } from 'vue'
import ReportContextLine from '~/components/Crm/ReportContextLine.vue'
import ReportDaysFilter from '~/components/Crm/ReportDaysFilter.vue'
import ReportFilterBar from '~/components/Crm/ReportFilterBar.vue'
import ReportTagSelect from '~/components/Crm/ReportTagSelect.vue'
import InputSelect from '~/components/Input/Select.vue'
import InputText from '~/components/Input/Text.vue'

const tag = (id: number, name: string, status: TagStatus = 'active'): Tag =>
  ({ id, name, status, category: 'Tier', description: '', created_at: new Date() })

describe('CrmReportContextLine', () => {
  it('shows the date range in the Buddhist era and the count', async () => {
    const wrapper = await mountSuspended(ReportContextLine, { props: { dateFrom: '2026-10-01', dateTo: '2026-11-30', count: 1063, unit: 'deals' } })
    expect(wrapper.get('[data-cy="report-context-range"]').text()).toBe('1 Oct 2569 - 30 Nov 2569')
    expect(wrapper.get('[data-cy="report-context-count"]').text()).toBe('1,063 deals')
  })

  it('reads "All time" with no range, and handles an open end', async () => {
    const wrapper = await mountSuspended(ReportContextLine, { props: { count: 3 } })
    expect(wrapper.text()).toBe('All time · 3 items')
    await wrapper.setProps({ dateFrom: '2026-10-01' })
    expect(wrapper.get('[data-cy="report-context-range"]').text()).toBe('From 1 Oct 2569')
  })
})

describe('CrmReportTagSelect', () => {
  beforeEach(() => {
    useTagsStore().items = [tag(1, 'Tier 1'), tag(2, 'Old', 'inactive'), tag(3, 'VIP')]
  })

  it('offers All tags plus the active tags, and maps All back to an empty filter', async () => {
    const wrapper = await mountSuspended(ReportTagSelect, { props: { modelValue: '' } })
    const select = wrapper.getComponent(InputSelect)
    expect(select.props('modelValue')).toBe('all')
    expect((select.props('options') as Select[]).map(option => option.value)).toEqual(['all', 'Tier 1', 'VIP'])

    select.vm.$emit('update:model-value', 'VIP')
    select.vm.$emit('update:model-value', 'all')
    expect(wrapper.emitted('update:modelValue')).toEqual([['VIP'], ['']])
  })

  it('keeps a tag from an older link listed even when it is no longer active', async () => {
    const wrapper = await mountSuspended(ReportTagSelect, { props: { modelValue: 'Old' } })
    const select = wrapper.getComponent(InputSelect)
    expect(select.props('modelValue')).toBe('Old')
    expect((select.props('options') as Select[]).map(option => option.value)).toEqual(['all', 'Old', 'Tier 1', 'VIP'])
  })
})

describe('CrmReportDaysFilter', () => {
  it('emits the typed number as a string and names the box for screen readers', async () => {
    const wrapper = await mountSuspended(ReportDaysFilter, {
      props: { modelValue: '14', prefix: 'Idle at least', label: 'Days with no activity', name: 'minDays' },
    })
    expect(wrapper.text()).toContain('Idle at least')
    expect(wrapper.get('input').attributes('aria-label')).toBe('Days with no activity')
    wrapper.getComponent(InputText).vm.$emit('update:model-value', 30)
    expect(wrapper.emitted('update:modelValue')?.[0]).toEqual(['30'])
  })
})

describe('CrmReportFilterBar', () => {
  it('makes the inputs inside it small by default', async () => {
    const Probe = defineComponent({
      setup: () => {
        const size = inject(INPUT_SIZE_KEY, 'md')
        return () => h('span', { 'data-cy': 'probe' }, size)
      },
    })
    const wrapper = await mountSuspended(ReportFilterBar, {
      props: { showClear: false, clearLabel: 'Clear' },
      slots: { default: () => h(Probe) },
    })
    expect(wrapper.get('[data-cy="probe"]').text()).toBe('sm')
  })
})
