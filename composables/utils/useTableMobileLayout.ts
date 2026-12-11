import TABLE_CARD_TYPE from '~/constants/tableCardType'

// How TableData lays out one row on a phone (below md): a compact row
// instead of a "Label: value" pair per column, so a screen shows several
// records rather than two or three.
//   title     the record's name, bold, next to the row's ⋮ menu
//   subtitle  one line of plain values joined by "·" (company · source)
//   chip      badges and inline selects (status, score)
//   meta      a small muted "Label value" line (owner, created)
// A column's own `mobile` wins; otherwise: the first data column is the
// title, STATUS columns are chips, UPDATED_AT is meta, and the remaining
// columns fill the subtitle (the first two) then meta.
export interface TableMobileLayout {
  title: TableDataColumn | undefined
  subtitle: TableDataColumn[]
  chips: TableDataColumn[]
  meta: TableDataColumn[]
}

const SUBTITLE_DEFAULT_COUNT = 2

const isControlColumn = (column: TableDataColumn) =>
  column.type === TABLE_CARD_TYPE.ACTION || column.type === TABLE_CARD_TYPE.SELECTED

export const mobileRowLayout = (columns: TableDataColumn[]): TableMobileLayout => {
  const data = columns.filter(column => !isControlColumn(column) && column.mobile !== 'hide')
  const title = data.find(column => column.mobile === 'title')
    ?? data.find(column => !column.mobile)
  const layout: TableMobileLayout = { title, subtitle: [], chips: [], meta: [] }
  let defaultSubtitles = 0
  for (const column of data) {
    if (column === title) continue
    let slot = column.mobile
    if (!slot || slot === 'title') {
      if (column.type === TABLE_CARD_TYPE.STATUS) slot = 'chip'
      else if (column.type === TABLE_CARD_TYPE.UPDATED_AT) slot = 'meta'
      else if (defaultSubtitles < SUBTITLE_DEFAULT_COUNT) {
        slot = 'subtitle'
        defaultSubtitles++
      } else slot = 'meta'
    }
    if (slot === 'subtitle') layout.subtitle.push(column)
    else if (slot === 'chip') layout.chips.push(column)
    else layout.meta.push(column)
  }
  return layout
}

// Whether a cell has anything worth a place on the compact row: empty text,
// "-" and STATUS's `isNoData` are left out rather than shown as a bare dash.
export const hasMobileCellValue = (value: unknown): boolean => {
  if (value === null || value === undefined) return false
  if (typeof value === 'string') return value.trim() !== '' && value.trim() !== '-'
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'object' && (value as { isNoData?: boolean }).isNoData) return false
  return true
}
