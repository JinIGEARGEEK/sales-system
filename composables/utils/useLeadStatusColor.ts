// Badge coloring for Lead status, shared between the list (badge and inline
// status select) and detail pages: New blue, Contacted purple, Qualified
// green, Nurturing amber, Disqualified red — in the same order the Leads list groups them
// (sort=status).
const LEAD_STATUS_COLOR: Record<LeadStatus, BadgeColor> = {
  New: 'info',
  Contacted: 'purple',
  Qualified: 'success',
  Nurturing: 'warning',
  Disqualified: 'error',
}

export const useLeadStatusColor = () => {
  const leadStatusColor = (status: LeadStatus) => badgeColorFromMap(status, LEAD_STATUS_COLOR)

  return { leadStatusColor }
}
