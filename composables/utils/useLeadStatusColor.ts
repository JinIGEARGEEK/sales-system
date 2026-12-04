// Badge coloring for Lead status, shared between the list (badge and inline
// status select) and detail pages. Statuses are Admin-configurable
// (useLeadStagesStore), so a status's meaning comes first: qualified green,
// parked amber, disqualified red. Then the seeded names' own hues (New blue,
// Contacted purple), and an Admin-added status gets one of the remaining
// colours by its id, so it stays the same everywhere.
const SEEDED_COLOR: Record<string, BadgeColor> = {
  New: 'info',
  Contacted: 'purple',
  Qualified: 'success',
  Nurturing: 'warning',
  Disqualified: 'error',
}
const MEANING_COLOR: Record<Exclude<LeadStageMeaning, 'normal'>, BadgeColor> = {
  qualified: 'success',
  parked: 'warning',
  disqualified: 'error',
}
const CUSTOM_PALETTE: BadgeColor[] = ['info', 'purple', 'neutral']

export const useLeadStatusColor = () => {
  const leadStagesStore = useLeadStagesStore()

  const leadStatusColor = (status: LeadStatus): BadgeColor => {
    const row = leadStagesStore.byName(status)
    const meaning = leadStageMeaning(row)
    if (meaning !== 'normal') return MEANING_COLOR[meaning]
    if (SEEDED_COLOR[status]) return badgeColorFromMap(status, SEEDED_COLOR)
    if (row) return CUSTOM_PALETTE[row.id % CUSTOM_PALETTE.length]!
    return 'neutral'
  }

  return { leadStatusColor }
}
