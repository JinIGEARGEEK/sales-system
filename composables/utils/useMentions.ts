// @mentions in notes (FR-CRM-034).
//
// Since 2026-12-17 a note is rich text (useRichText.ts): the editor writes a
// mention as `<span data-mention="<userId>">@First Last</span>` and the save
// sends the mentioned teammates' ids alongside as `mentioned_user_ids`
// (mentionedIdsIn reads the nodes). Legacy notes are plain text with a
// readable "@First Last" (the teammate's name exactly as GET /team-members
// gives it): the same helpers match those by name, so older notes still
// highlight and a typed or pasted "@Name" still counts. The API notifies each
// id whose mention is still in the note (api-system-spec.md §7.2), so
// deleting a mention before saving un-mentions it.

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
// written right after it; so "@Ann Leeson" mentions Ann Leeson, not also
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
// A rich-text note (HTML) contributes its `data-mention` nodes first, then
// any "@Name" typed or pasted as plain text; a legacy note is text only.
export const mentionedIdsIn = (text: string, members: MentionMember[]): number[] => {
  const ids = looksLikeHtml(text) ? mentionedIdsInHtml(text) : []
  scanMentions(plainText(text), members, (member) => {
    if (!ids.includes(member.id)) ids.push(member.id)
  })
  return ids
}

// Splits legacy plain text into plain and mention segments for display
// (legacyTextToHtml), marking only the given members' mentions.
export const splitMentions = (text: string, members: MentionMember[]): Array<{ text: string, mention: boolean, id?: number }> => {
  const segments: Array<{ text: string, mention: boolean, id?: number }> = []
  let from = 0
  scanMentions(text, members, (member, at, length) => {
    if (at < from) return
    if (at > from) segments.push({ text: text.slice(from, at), mention: false })
    segments.push({ text: text.slice(at, at + length), mention: true, id: member.id })
    from = at + length
  })
  if (from < text.length) segments.push({ text: text.slice(from), mention: false })
  return segments
}
