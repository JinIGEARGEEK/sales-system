import { describe, expect, it } from 'vitest'
import { hasMobileCellValue, mobileRowLayout } from '~/composables/utils/useTableMobileLayout'
import TABLE_CARD_TYPE from '~/constants/tableCardType'

const fields = (columns: TableDataColumn[]) => columns.map(column => column.field)

describe('mobileRowLayout', () => {
  it('derives the layout from column type and order when no column says', () => {
    const layout = mobileRowLayout([
      { label: '', field: 'select', type: TABLE_CARD_TYPE.SELECTED },
      { label: 'Name', field: 'name' },
      { label: 'Company', field: 'company' },
      { label: 'Source', field: 'source' },
      { label: 'Status', field: 'status', type: TABLE_CARD_TYPE.STATUS },
      { label: 'Owner', field: 'owner' },
      { label: 'Updated', field: 'updated', type: TABLE_CARD_TYPE.UPDATED_AT },
      { label: 'Action', field: 'action', type: TABLE_CARD_TYPE.ACTION },
    ])
    expect(layout.title?.field).toBe('name')
    expect(fields(layout.subtitle)).toEqual(['company', 'source'])
    expect(fields(layout.chips)).toEqual(['status'])
    expect(fields(layout.meta)).toEqual(['owner', 'updated'])
  })

  it('follows each column\'s own `mobile`, and leaves out hidden ones', () => {
    const layout = mobileRowLayout([
      { label: 'Code', field: 'code', mobile: 'meta' },
      { label: 'Title', field: 'title', mobile: 'title' },
      { label: 'Stage', field: 'stage', type: TABLE_CARD_TYPE.STATUS, mobile: 'subtitle' },
      { label: 'Notes', field: 'notes', mobile: 'hide' },
      { label: 'Value', field: 'value', mobile: 'chip' },
    ])
    expect(layout.title?.field).toBe('title')
    expect(fields(layout.subtitle)).toEqual(['stage'])
    expect(fields(layout.chips)).toEqual(['value'])
    expect(fields(layout.meta)).toEqual(['code'])
  })

  it('makes the first unassigned data column the title when none is marked', () => {
    const layout = mobileRowLayout([
      { label: 'Status', field: 'status', type: TABLE_CARD_TYPE.STATUS, mobile: 'chip' },
      { label: 'Name', field: 'name' },
    ])
    expect(layout.title?.field).toBe('name')
    expect(fields(layout.chips)).toEqual(['status'])
  })
})

describe('hasMobileCellValue', () => {
  it.each([
    [null, false],
    [undefined, false],
    ['', false],
    [' - ', false],
    [[], false],
    [{ isNoData: true }, false],
    ['Acme', true],
    [0, true],
    [{ title: 'New' }, true],
  ])('%j → %s', (value, expected) => {
    expect(hasMobileCellValue(value)).toBe(expected)
  })
})
