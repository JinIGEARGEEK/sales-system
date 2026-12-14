import { useI18n } from 'vue-i18n'

// Speed to lead: a new Lead not yet contacted turns amber after a day and red
// after three (red = overdue, design-system §5.7). Once anything is logged on
// it, the strip says how long the first contact took instead, in neutral.
export const LEAD_FIRST_CONTACT_WARN_HOURS = 24
export const LEAD_FIRST_CONTACT_LATE_HOURS = 72

const HOUR_MS = 60 * 60 * 1000

export interface LeadAgeInfo {
  // Since created_at.
  ageHours: number
  // created_at → the earliest Activity; null while nothing is logged.
  firstContactHours: number | null
  tone: 'default' | 'muted' | 'warning' | 'error'
}

// `waiting`: the Lead is still open (not converted, Disqualified or parked),
// so an uncontacted one is a problem worth colouring.
export const leadAgeInfo = (
  createdAt: Date | string,
  firstActivityAt: Date | string | null,
  waiting: boolean,
  now: Date = new Date(),
): LeadAgeInfo => {
  const created = new Date(createdAt).getTime()
  const ageHours = Math.max(0, (now.getTime() - created) / HOUR_MS)
  const firstContactHours = firstActivityAt === null ? null : Math.max(0, (new Date(firstActivityAt).getTime() - created) / HOUR_MS)
  let tone: LeadAgeInfo['tone'] = 'default'
  if (firstContactHours === null) {
    if (!waiting) tone = 'muted'
    else if (ageHours >= LEAD_FIRST_CONTACT_LATE_HOURS) tone = 'error'
    else if (ageHours >= LEAD_FIRST_CONTACT_WARN_HOURS) tone = 'warning'
  }
  return { ageHours, firstContactHours, tone }
}

// "5 min", "3 h", "4 days" (vue-i18n plurals).
export const useDurationInWords = () => {
  const { t } = useI18n()
  return (hours: number): string => {
    if (hours < 1) {
      const minutes = Math.max(1, Math.floor(hours * 60))
      return t('crm.leads.detail.age.minutes', { count: minutes }, minutes)
    }
    if (hours < 24) {
      const whole = Math.floor(hours)
      return t('crm.leads.detail.age.hours', { count: whole }, whole)
    }
    const days = Math.floor(hours / 24)
    return t('crm.leads.detail.age.days', { count: days }, days)
  }
}
