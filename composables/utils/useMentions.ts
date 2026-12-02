// @mentions in Activity notes (FR-CRM-034).
//
// Format: the note keeps plain, readable text — "@First Last", the
// teammate's name exactly as GET /team-members gives it — and the save sends
// the mentioned teammates' ids alongside as `mentioned_user_ids`. The API
// notifies each id whose "@name" is still in the note (api-system-spec.md
// §7.2), so deleting a mention from the text before saving un-mentions it.
// Plain text rather than a `@[Name](user:ID)` token keeps the note readable
// everywhere it already goes (timelines, CSV, Open API) with no renderer.

interface MentionMember { id: number, name: string }

// The "@query" being typed just before the caret, or null when the caret
// isn't in one. The "@" must start the text or follow whitespace/an opening
// bracket or quote, so an email address ("a@b.co") never opens suggestions.
// The query may contain spaces (names do) but no newline or second "@".
export const findMentionQuery = (text: string, caret: number): { start: number, query: string } | null => {
  const before = text.slice(0, caret)
  const start = before.lastIndexOf('@')
  if (start < 0) return null
  if (start > 0 && !/[\s([{"'“‘]/.test(before[start - 1] ?? '')) return null
  const query = before.slice(start + 1)
  if (query.length > 40 || /[\n@]/.test(query)) return null
  return { start, query }
}

// Members whose name contains the query (case-insensitive), names starting
// with it first; an empty query offers everyone. Empty when nothing matches,
// which is also what closes the suggestions once the user types past a name.
export const filterMentionCandidates = <T extends MentionMember>(members: T[], query: string, limit = 6): T[] => {
  const q = query.trim().toLowerCase()
  const named = members.filter(m => m.name.trim())
  if (!q) return named.slice(0, limit)
  const starts = named.filter(m => m.name.toLowerCase().startsWith(q))
  const contains = named.filter(m => !m.name.toLowerCase().startsWith(q) && m.name.toLowerCase().includes(q))
  return [...starts, ...contains].slice(0, limit)
}

// Replaces the "@query" at [start, caret) with "@Name " and returns the new
// text and where the caret goes (just after the inserted space).
export const insertMention = (text: string, start: number, caret: number, name: string): { text: string, caret: number } => {
  const inserted = `@${name.trim()} `
  return { text: text.slice(0, start) + inserted + text.slice(caret), caret: start + inserted.length }
}

// Walks every "@" in text and, at each, takes the longest member name
// written right after it — so "@Ann Leeson" mentions Ann Leeson, not also
// Ann Lee. Case-insensitive, no word boundary after the name (Thai text runs
// straight on: "@สมชาย ใจดีครับ"), mirroring the API's check.
const scanMentions = <T extends MentionMember>(text: string, members: T[], onMatch: (member: T, at: number, length: number) => void) => {
  const lower = text.toLowerCase()
  const byLength = members
    .map(member => ({ member, name: member.name.trim().toLowerCase() }))
    .filter(m => m.name)
    .sort((a, b) => b.name.length - a.name.length)
  for (let at = lower.indexOf('@'); at >= 0; at = lower.indexOf('@', at + 1)) {
    const match = byLength.find(m => lower.startsWith(m.name, at + 1))
    if (match) onMatch(match.member, at, match.name.length + 1)
  }
}

// The ids of the members text @mentions, each once, in order of appearance.
export const mentionedIdsIn = (text: string, members: MentionMember[]): number[] => {
  const ids: number[] = []
  scanMentions(text, members, (member) => {
    if (!ids.includes(member.id)) ids.push(member.id)
  })
  return ids
}

// Splits text into plain and mention segments for display (CrmMentionText),
// marking only the given members' mentions.
export const splitMentions = (text: string, members: MentionMember[]): Array<{ text: string, mention: boolean }> => {
  const segments: Array<{ text: string, mention: boolean }> = []
  let from = 0
  scanMentions(text, members, (_member, at, length) => {
    if (at < from) return
    if (at > from) segments.push({ text: text.slice(from, at), mention: false })
    segments.push({ text: text.slice(at, at + length), mention: true })
    from = at + length
  })
  if (from < text.length) segments.push({ text: text.slice(from), mention: false })
  return segments
}
