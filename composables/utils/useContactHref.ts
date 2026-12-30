// tel:/mailto:/LINE link for a contact value (CrmContactAction), or null
// when it isn't usable yet. LINE: an Official Account ID starts with "@"
// (line.me/R/ti/p/@id); a personal ID uses the ~ form (line.me/ti/p/~id).
export type ContactKind = 'phone' | 'email' | 'line'

// What using each one is logged as (LINE has no activity type of its own).
export const CONTACT_ACTIVITY: Record<ContactKind, ActivityType> = {
  phone: 'call',
  email: 'email',
  line: 'note',
}

export const contactHref = (kind: ContactKind, raw: string | null | undefined): string | null => {
  const value = (raw ?? '').trim()
  if (!value) return null
  if (kind === 'phone') {
    const digits = value.replace(/[^\d+]/g, '')
    return digits.replace(/\D/g, '').length >= 6 ? `tel:${digits}` : null
  }
  if (kind === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? `mailto:${value}` : null
  if (/\s/.test(value)) return null
  return value.startsWith('@')
    ? `https://line.me/R/ti/p/${encodeURIComponent(value)}`
    : `https://line.me/ti/p/~${encodeURIComponent(value)}`
}
