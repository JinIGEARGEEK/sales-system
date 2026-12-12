import { describe, it, expect, vi } from 'vitest'
import { h } from 'vue'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import TableData from '~/components/Table/Data.vue'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

// Same reasoning as tests/AccessGate: mountSuspended doesn't install the i18n
// plugin, and these tests only care about selection, not labels.
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const columns = [
  { label: '', field: 'select', type: TABLE_CARD_TYPE.SELECTED },
  { label: 'Name', field: 'name' },
]
const rows = [
  { id: 1, name: 'Alpha' },
  { id: 2, name: 'Beta' },
]

// The mobile card list (md:hidden) is rendered in the DOM alongside the
// desktop table (happy-dom doesn't apply the breakpoint) so scope to it.
// Its first checkbox is Select all, then one per row.
const mobileCheckboxes = (component: Awaited<ReturnType<typeof mountSuspended>>) =>
  component.find('.md\\:hidden').findAll('[role="checkbox"]')

describe('TableData selection', () => {
  it('adds the tapped row on mobile instead of replacing the selection', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })

    await mobileCheckboxes(component)[1]!.trigger('click')

    const emitted = component.emitted('update:selectValue')
    expect(emitted?.at(-1)?.[0]).toEqual([rows[0]])
  })

  it('shows Select all as indeterminate when only some rows are selected', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })

    await mobileCheckboxes(component)[1]!.trigger('click')

    expect(mobileCheckboxes(component)[0]!.attributes('aria-checked')).toBe('mixed')
  })
})

describe('TableData compact mobile rows', () => {
  const leadColumns: TableDataColumn[] = [
    { label: 'Name', field: 'name', mobile: 'title', mobileTo: row => `/crm/leads/${row.id}` },
    { label: 'Company', field: 'company', mobile: 'subtitle' },
    { label: 'Source', field: 'source', mobile: 'subtitle' },
    { label: 'Status', field: 'status', type: TABLE_CARD_TYPE.STATUS, mobile: 'chip' },
    { label: 'Assigned To', field: 'owner', mobile: 'meta' },
    { label: 'Action', field: 'action', type: TABLE_CARD_TYPE.ACTION, actions: [{ label: 'View', emitName: 'viewDetail', isBorderBottom: false }] },
  ]
  const leadRows = [
    { id: 7, name: 'Somchai', company: 'Acme', source: 'Website', status: { title: 'New', color: 'info' }, owner: 'Nok' },
    { id: 8, name: 'Malee', company: '-', source: 'Referral', status: { isNoData: true }, owner: '' },
  ]

  it('puts the name first as a link to the record, the rest on labelled-free lines', async () => {
    const component = await mountSuspended(TableData, { props: { columns: leadColumns, rows: leadRows } })
    const mobile = component.find('.md\\:hidden')
    const [first, second] = mobile.findAll('[data-cy="table-mobile-row"]')

    const title = first!.find('[data-cy="table-mobile-title"] a')
    expect(title.text()).toBe('Somchai')
    expect(title.attributes('href')).toBe('/crm/leads/7')
    expect(first!.find('[data-cy="table-mobile-subtitle"]').text().replace(/\s+/g, '')).toBe('Acme·Website')
    expect(first!.find('[data-cy="table-mobile-chips"]').text()).toContain('New')
    expect(first!.find('[data-cy="table-mobile-meta"]').findAll('dt, dd').map(el => el.text())).toEqual(['Assigned To', 'Nok'])
    // Column labels only label the meta line; no per-field "Company"/"Source".
    expect(first!.text()).not.toContain('Company')
    expect(first!.find('[data-cy="action-btn-mobile"]').exists()).toBe(true)

    // Empty cells drop out rather than showing "-".
    expect(second!.find('[data-cy="table-mobile-subtitle"]').text()).toBe('Referral')
    expect(second!.find('[data-cy="table-mobile-chips"]').exists()).toBe(false)
    expect(second!.find('[data-cy="table-mobile-meta"]').exists()).toBe(false)
  })

  it('renders a #cell slot (e.g. an inline status select) in its mobile place', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns: leadColumns, rows: leadRows },
      slots: { 'cell-status': ({ row }: { row: TableRowData }) => h('button', { 'data-cy': 'status-select' }, `status ${String(row.id)}`) },
    })
    const rowsOnMobile = component.find('.md\\:hidden').findAll('[data-cy="table-mobile-row"]')
    // Shown even where the value is empty, since the page renders it.
    expect(rowsOnMobile[1]!.find('[data-cy="table-mobile-chips"] [data-cy="status-select"]').text()).toBe('status 8')
  })

  it('does not stretch the title link over the row while selecting', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns: [{ label: '', field: 'select', type: TABLE_CARD_TYPE.SELECTED }, ...leadColumns], rows: leadRows, isShowSelect: true, selectValue: [] },
    })
    const title = component.find('.md\\:hidden [data-cy="table-mobile-title"] a')
    expect(title.classes()).not.toContain('row-stretched-link')
  })
})
