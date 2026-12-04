// Lead statuses are Admin-configurable now: useLeadStagesStore (stores/leadStages.ts).

// ── Duplicate detection (simple lead dedup) ─────────────────────────

export const findDuplicateLeads = (leads: Lead[], email: string, phone: string, excludeId?: number): Lead[] => {
  const normalizedEmail = email.trim().toLowerCase()
  const normalizedPhone = phone.trim()
  if (!normalizedEmail && !normalizedPhone) return []

  return leads.filter((lead) => {
    if (lead.id === excludeId) return false
    const emailMatch = !!normalizedEmail && lead.email.trim().toLowerCase() === normalizedEmail
    const phoneMatch = !!normalizedPhone && lead.phone.trim() === normalizedPhone
    return emailMatch || phoneMatch
  })
}
