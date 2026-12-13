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

// The desktop table is in the DOM too (`hidden md:block`); scope to it.
const desktop = (component: Awaited<ReturnType<typeof mountSuspended>>) => component.find('.md\\:block')

describe('TableData sorting', () => {
  const sortable = [
    { label: 'Name', field: 'name', isSort: true },
    { label: 'Owner', field: 'owner', isSort: true },
  ]

  it('emits sort ascending on the first click and flips on the next, with aria-sort', async () => {
    const component = await mountSuspended(TableData, { props: { columns: sortable, rows } })
    const nameHeader = () => component.find('[data-cy="sort-name"]')

    expect(nameHeader().element.closest('th')!.getAttribute('aria-sort')).toBe('none')
    await nameHeader().trigger('click')
    await nameHeader().trigger('click')
    await component.find('[data-cy="sort-owner"]').trigger('click')

    expect(component.emitted('sort')).toEqual([['name', 'asc'], ['name', 'desc'], ['owner', 'asc']])
    expect(component.find('[data-cy="sort-owner"]').element.closest('th')!.getAttribute('aria-sort')).toBe('ascending')
    expect(nameHeader().element.closest('th')!.getAttribute('aria-sort')).toBe('none')
  })

  it('shows a controlled sort passed in (e.g. restored from the URL)', async () => {
    const component = await mountSuspended(TableData, { props: { columns: sortable, rows, sortField: 'owner', sortDir: 'desc' } })

    expect(component.find('[data-cy="sort-owner"]').element.closest('th')!.getAttribute('aria-sort')).toBe('descending')
    await component.find('[data-cy="sort-owner"]').trigger('click')
    expect(component.emitted('sort')?.at(-1)).toEqual(['owner', 'asc'])
  })
})

describe('TableData empty state', () => {
  it('shows the empty title and emits empty-action from its CTA', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows: [], emptyTitle: 'No leads yet', emptyActionLabel: 'Add Lead' },
    })

    const empty = component.find('[data-cy="table-empty"]')
    expect(empty.attributes('data-empty-variant')).toBe('empty')
    expect(empty.text()).toContain('No leads yet')
    await component.find('[data-cy="table-empty-action"]').trigger('click')
    expect(component.emitted('emptyAction')).toHaveLength(1)
    expect(component.emitted('clearFilters')).toBeUndefined()
  })

  it('offers Clear filters instead of the CTA while filtered', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows: [], emptyTitle: 'No leads yet', emptyActionLabel: 'Add Lead', filtered: true },
    })

    const empty = component.find('[data-cy="table-empty"]')
    expect(empty.attributes('data-empty-variant')).toBe('filtered')
    expect(empty.text()).toContain('global.table.empty.filteredTitle')
    expect(empty.text()).not.toContain('No leads yet')
    await component.find('[data-cy="table-empty-action"]').trigger('click')
    expect(component.emitted('clearFilters')).toHaveLength(1)
    expect(component.emitted('emptyAction')).toBeUndefined()
  })

  it('shows no empty state while loading', async () => {
    const component = await mountSuspended(TableData, { props: { columns, rows: [], loading: true } })
    expect(component.find('[data-cy="table-empty"]').exists()).toBe(false)
  })
})

describe('TableData select mode (desktop)', () => {
  const headerCheckbox = (component: Awaited<ReturnType<typeof mountSuspended>>) =>
    desktop(component).find('thead [role="checkbox"]')

  it('selects every row from the header checkbox, and Escape clears it', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })

    await headerCheckbox(component).trigger('click')
    expect(component.emitted('update:selectValue')?.at(-1)?.[0]).toEqual(rows)
    expect(headerCheckbox(component).attributes('aria-checked')).toBe('true')

    await component.trigger('keydown', { key: 'Escape' })
    expect(component.emitted('update:selectValue')?.at(-1)?.[0]).toEqual([])
  })

  it('toggles one row from its checkbox', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns, rows, isShowSelect: true, selectValue: [] },
    })
    const rowCheckbox = () => desktop(component).findAll('tbody [role="checkbox"]')[1]!

    await rowCheckbox().trigger('click')
    expect(component.emitted('update:selectValue')?.at(-1)?.[0]).toEqual([rows[1]])
    await rowCheckbox().trigger('click')
    expect(component.emitted('update:selectValue')?.at(-1)?.[0]).toEqual([])
  })
})

describe('TableData STATUS cell (TableCardStatus)', () => {
  const statusColumns = [{ label: 'Score', field: 'score', type: TABLE_CARD_TYPE.STATUS }]
  const cell = (component: Awaited<ReturnType<typeof mountSuspended>>) => desktop(component).find('tbody td')

  it('renders the badge icon, title, quieter detail and hover hint', async () => {
    const component = await mountSuspended(TableData, {
      props: {
        columns: statusColumns,
        rows: [{ id: 1, score: { title: 'Hot', badgeIcon: 'material-symbols:local-fire-department-outline', detail: '88', hint: 'Lead score 88/100', color: 'error' } }],
      },
    })

    const badge = cell(component).find('[title="Lead score 88/100"]')
    expect(badge.exists()).toBe(true)
    expect(badge.classes()).toContain('rounded-full')
    expect(badge.find('[class*="i-material-symbols:local-fire-department-outline"]').exists()).toBe(true)
    expect(badge.text()).toContain('Hot')
    expect(badge.find('.opacity-70').text()).toBe('88')
  })

  it('renders a plain pill without the optional fields, and a dash for no data', async () => {
    const component = await mountSuspended(TableData, {
      props: {
        columns: statusColumns,
        rows: [{ id: 1, score: { title: 'Open', color: 'info' } }, { id: 2, score: { isNoData: true } }],
      },
    })

    const [first, second] = desktop(component).findAll('tbody tr')
    expect(first!.text()).toBe('Open')
    expect(first!.find('.opacity-70').exists()).toBe(false)
    expect(first!.find('.iconify').exists()).toBe(false)
    expect(first!.find('[title]').exists()).toBe(false)
    expect(second!.text()).toBe('-')
  })
})

describe('TableData compact mobile rows', () => {
  const leadColumns: TableDataColumn[] = [
    { label: 'Name', field: 'name', mobile: 'title', to: row => `/crm/leads/${row.id}` },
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

describe('TableData linked name column (`to`)', () => {
  const linkColumns: TableDataColumn[] = [
    { label: 'Name', field: 'name', to: row => (row.id === 3 ? undefined : `/crm/companies/${row.id}`) },
    { label: 'Owner', field: 'owner', mobile: 'meta', emptyText: 'Unassigned' },
  ]
  const linkRows = [
    { id: 1, name: 'Acme', owner: 'Nok' },
    { id: 3, name: 'No link', owner: '' },
  ]

  it('renders the name as a real link to the record on desktop', async () => {
    const component = await mountSuspended(TableData, { props: { columns: linkColumns, rows: linkRows } })
    const links = desktop(component).findAll('[data-cy="table-cell-link"]')

    expect(links).toHaveLength(1)
    expect(links[0]!.element.tagName).toBe('A')
    expect(links[0]!.attributes('href')).toBe('/crm/companies/1')
    expect(links[0]!.text()).toBe('Acme')
    expect(links[0]!.classes()).toEqual(expect.arrayContaining(['hover:underline', 'hover:text-(--color-primary)']))
    // No target: plain text, not a dead link.
    expect(desktop(component).findAll('tbody tr')[1]!.find('a').exists()).toBe(false)
    expect(desktop(component).findAll('tbody tr')[1]!.text()).toContain('No link')
  })

  it('uses the same link for the phone title', async () => {
    const component = await mountSuspended(TableData, { props: { columns: linkColumns, rows: linkRows } })
    const title = component.find('.md\\:hidden [data-cy="table-mobile-title"] a')
    expect(title.attributes('href')).toBe('/crm/companies/1')
  })

  it('lets a #cell slot replace the link', async () => {
    const component = await mountSuspended(TableData, {
      props: { columns: linkColumns, rows: linkRows },
      slots: { 'cell-name': ({ row }: { row: TableRowData }) => h('span', { 'data-cy': 'custom-name' }, String(row.name)) },
    })
    expect(desktop(component).find('[data-cy="table-cell-link"]').exists()).toBe(false)
    expect(desktop(component).findAll('[data-cy="custom-name"]')).toHaveLength(2)
  })

  it('shows `emptyText` for an empty cell on desktop and drops it from the phone row', async () => {
    const component = await mountSuspended(TableData, { props: { columns: linkColumns, rows: linkRows } })
    const [, unowned] = desktop(component).findAll('tbody tr')
    expect(unowned!.text()).toContain('Unassigned')

    const phoneRows = component.find('.md\\:hidden').findAll('[data-cy="table-mobile-row"]')
    expect(phoneRows[0]!.find('[data-cy="table-mobile-meta"]').text()).toContain('Nok')
    expect(phoneRows[1]!.find('[data-cy="table-mobile-meta"]').exists()).toBe(false)
    expect(phoneRows[1]!.text()).not.toContain('Unassigned')
  })
})

describe('TableData column widths', () => {
  const widthColumns = [
    { label: 'Name', field: 'name' },
    { label: 'Email', field: 'email', width: 200 },
    { label: 'Phone', field: 'phone', fit: true, width: 140 },
    { label: 'Status', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS, width: 140 },
    { label: 'Action', field: 'action', type: TABLE_CARD_TYPE.ACTION, actions: [] },
  ]
  const widthRows = [{ id: 1, name: 'Alpha', email: 'a@example.com', phone: '081-234-5678', statusBadge: { label: 'Active', color: 'success' } }]

  const desktopCells = async () => {
    const component = await mountSuspended(TableData, { props: { columns: widthColumns, rows: widthRows } })
    return component.find('table tbody tr').findAll('td')
  }

  it('shrinks short columns to their content and never wraps them', async () => {
    const [, , phone, status, action] = await desktopCells()
    for (const cell of [phone!, status!, action!]) {
      expect(cell.attributes('style')).toContain('width: 1%')
      expect(cell.classes()).toContain('whitespace-nowrap')
    }
  })

  it('treats a text column\'s width as a minimum, and gives the name column one', async () => {
    const [name, email] = await desktopCells()
    expect(email!.attributes('style')).toContain('min-width: 200px')
    expect(name!.attributes('style')).toContain('min-width: 180px')
    expect(name!.classes()).not.toContain('whitespace-nowrap')
  })
})
