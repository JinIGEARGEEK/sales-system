interface Select {
  label: string
  value: string | number
}

// One action of a list page's header (CrmHeaderActions).
interface CrmHeaderAction {
  // Stable id for v-for.
  key: string
  label: string
  // Material Symbols name.
  icon?: string
  // Icon for its entry in the phone ⋮ menu when the desktop button has none.
  menuIcon?: string
  onSelect?: () => unknown
  to?: string
  // The page's main action (Add …): a filled button, and the one that stays
  // visible on a phone. One per header; the others are outlined.
  primary?: boolean
  // A quiet link-like button on desktop (e.g. the Leads scoring guide).
  variant?: 'ghost'
  // Shorter phone label for the primary action (defaults to `label`, which
  // stays its accessible name).
  mobileLabel?: string
  disabled?: boolean
  dataCy?: string
  // A menu of its own (e.g. Import): a dropdown button on desktop, a
  // submenu in ⋮ on a phone.
  children?: import('@nuxt/ui').DropdownMenuItem[]
  // Extra props for the desktop button only (e.g. a size tweak).
  attrs?: Record<string, unknown>
  // Kept in the ⋮ menu at every screen size, not only on a phone: a record
  // page's secondary actions (Add to campaign, Delete).
  overflow?: boolean
  // A destructive entry (Delete): red in the ⋮ menu.
  color?: 'error'
}
