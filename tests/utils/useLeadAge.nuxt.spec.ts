import { describe, it, expect } from 'vitest'
import { LEAD_FIRST_CONTACT_LATE_HOURS, LEAD_FIRST_CONTACT_WARN_HOURS, leadAgeInfo } from '~/composables/utils/useLeadAge'

const NOW = new Date(2026, 11, 12, 12)
const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * 60 * 60 * 1000)

// Speed to lead on the Lead detail summary strip: an open Lead nobody has
// contacted turns amber after a day, red after three; once anything is
// logged the strip reports the first-contact time in neutral.
describe('leadAgeInfo', () => {
  it('an open, uncontacted Lead is fine for its first day', () => {
    expect(leadAgeInfo(hoursAgo(5), null, true, NOW)).toEqual({ ageHours: 5, firstContactHours: null, tone: 'default' })
  })

  it('turns amber past a day and red past three while still uncontacted', () => {
    expect(leadAgeInfo(hoursAgo(LEAD_FIRST_CONTACT_WARN_HOURS), null, true, NOW).tone).toBe('warning')
    expect(leadAgeInfo(hoursAgo(LEAD_FIRST_CONTACT_LATE_HOURS - 1), null, true, NOW).tone).toBe('warning')
    expect(leadAgeInfo(hoursAgo(LEAD_FIRST_CONTACT_LATE_HOURS), null, true, NOW).tone).toBe('error')
  })

  it('is muted, never red, when the Lead is no longer waiting (converted, Disqualified, parked)', () => {
    expect(leadAgeInfo(hoursAgo(500), null, false, NOW).tone).toBe('muted')
  })

  it('reports how long the first contact took, in neutral', () => {
    const info = leadAgeInfo(hoursAgo(100), hoursAgo(97), true, NOW)
    expect(info.firstContactHours).toBe(3)
    expect(info.tone).toBe('default')
  })

  it('never goes negative (clock skew, a backdated activity)', () => {
    const info = leadAgeInfo(hoursAgo(-1), hoursAgo(10), true, NOW)
    expect(info.ageHours).toBe(0)
    expect(info.firstContactHours).toBe(0)
  })
})
