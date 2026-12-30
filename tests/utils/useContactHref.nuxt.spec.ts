import { describe, it, expect } from 'vitest'

// CrmContactAction's links: only for values that look usable.
describe('contactHref', () => {
  it('dials a phone number with its formatting stripped', () => {
    expect(contactHref('phone', '062-171-6163')).toBe('tel:0621716163')
    expect(contactHref('phone', '+66 62 171 6163')).toBe('tel:+66621716163')
    expect(contactHref('phone', '12')).toBeNull()
    expect(contactHref('phone', '')).toBeNull()
  })

  it('mails a complete address only', () => {
    expect(contactHref('email', ' pim@example.com ')).toBe('mailto:pim@example.com')
    expect(contactHref('email', 'pim@')).toBeNull()
  })

  it('opens LINE: @ IDs as Official Accounts, others as personal IDs', () => {
    expect(contactHref('line', '@igeargeek')).toBe('https://line.me/R/ti/p/%40igeargeek')
    expect(contactHref('line', 'yossapat')).toBe('https://line.me/ti/p/~yossapat')
    expect(contactHref('line', 'two words')).toBeNull()
  })

  it('logs each button as its own activity type', () => {
    expect(CONTACT_ACTIVITY).toEqual({ phone: 'call', email: 'email', line: 'line' })
  })
})
