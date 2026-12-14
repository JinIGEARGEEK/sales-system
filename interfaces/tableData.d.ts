// A table row can be any domain record (Company, Contact, Deal, ...): the
// table itself only ever accesses fields dynamically by name, so it doesn't
// need (and shouldn't assume) a concrete shape.
type TableRowData = Record<string, unknown>

interface TableDataColumn {
  label: string
  align?: string
  field: string
  actions?: TableDataColumnActions[]
  // A minimum width in px; the column can grow into spare room (TableData).
  // Only for columns with long values: a short or often-empty column left
  // without one sizes to its content.
  width?: number
  // Shrink to the widest value/header and don't wrap: for short values
  // (dates, money, counts, phone numbers). On by default for ACTION,
  // SELECTED, STATUS, TOGGLE_ACTION, CHECKBOX_ACTION and UPDATED_AT columns;
  // `fit: false` turns it off.
  fit?: boolean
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
  // The record this cell opens (the name column of a list): a real link on
  // desktop (primary + underline on hover, cmd/middle-click opens a new tab)
  // and, as the phone title, a link that makes the whole row tappable. For a
  // plain-text column (no `type`); an empty result renders plain text.
  to?: (row: TableRowData) => string | undefined
  // Desktop text for an empty plain cell (e.g. "Unassigned" for a record
  // with no owner). The phone row leaves an empty cell out instead, so the
  // row mapping passes '' rather than the placeholder.
  emptyText?: string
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