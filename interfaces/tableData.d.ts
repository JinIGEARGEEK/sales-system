// A table row can be any domain record (Company, Contact, Deal, ...): the
// table itself only ever accesses fields dynamically by name, so it doesn't
// need (and shouldn't assume) a concrete shape.
type TableRowData = Record<string, unknown>

interface TableDataColumn {
  label: string
  align?: string
  field: string
  actions?: TableDataColumnActions[]
  width?: number
  isSort?: boolean
  type?: string
  // Explanatory text for column headers whose values aren't self-evident
  // (e.g. abbreviations like MQL/SQL): rendered as an info icon + UTooltip
  // next to the label. Omit for self-explanatory columns.
  tooltip?: string
  // Where this column goes in a phone's compact row (TableData below md):
  // 'title' (the bold first line, one per table), 'subtitle' (the line under
  // it, values joined by "·"), 'chip' (badges/inline selects), 'meta' (a
  // small muted "Label value" line) or 'hide'. Omitted: worked out by
  // `mobileRowLayout` (useTableMobileLayout.ts) from the column's type and
  // order, so a table without it still reads well.
  mobile?: TableMobileSlot
  // Phone only: makes the title a link to the record (and the whole row
  // tappable), for a title column that's plain text on desktop.
  mobileTo?: (row: TableRowData) => string
}

type TableMobileSlot = 'title' | 'subtitle' | 'chip' | 'meta' | 'hide'

interface TableDataColumnActions {
  label: string
  emitName: string
  isBorderBottom: boolean
  hideIf?: (row: TableRowData) => boolean
}

interface TableTypeLink {
  path: string
  label: string
}

interface TableTypeUpdatedAt {
  updatedAt: string
  updatedById: number
  updatedByName: string
  path: string
}