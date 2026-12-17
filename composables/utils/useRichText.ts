// Rich-text notes: the helpers every note box and note display shares
// (FR-CRM-034). The stored value of an Activity's `notes`, a Team Board
// comment's `body` and an Outcome note's `content` is a sanitized HTML string
// (the API enforces the allow-list on write); rows written before 2026-12-17
// are plain text. Nothing here needs DOMPurify, so a list page that only
// needs a one-line excerpt doesn't download it: the sanitizer lives in
// `useRichTextSanitize.ts`, used by CrmRichText and the editor.

// The allow-list, identical to the API's. Anything else is stripped.
export const RICH_TEXT_TAGS = [
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'ul', 'ol', 'li',
  'blockquote', 'code', 'pre', 'a', 'h2', 'h3', 'hr', 'span',
] as const
// `a` keeps href (+ the target/rel the sanitizer sets), `span` only a
// numeric data-mention.
export const RICH_TEXT_ATTRIBUTES = ['href', 'target', 'rel', 'data-mention'] as const
// href schemes a link may use.
export const RICH_TEXT_LINK_PATTERN = /^(?:https?:|mailto:|tel:)/i
// The API's hard cap on the stored HTML.
export const RICH_TEXT_MAX_BYTES = 20000
// A plain-text limit for comments and notes (the API counts the text rendering).
export const RICH_TEXT_MAX_CHARS = 4000

// A stored value is HTML when it has a tag-like "<a" or "</"; anything else
// is a legacy plain-text note.
export const looksLikeHtml = (value: string | null | undefined): boolean => /<[a-z/]/i.test(value ?? '')

export const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

// A legacy plain-text note as HTML: escaped, blank lines start a paragraph,
// single line breaks stay `<br>`. `mentionMembers` (the teammates the API
// recorded as mentioned) get their "@Name" wrapped in a mention span.
export const legacyTextToHtml = (text: string, mentionMembers: Array<{ id: number, name: string }> = []): string => {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const html = (mentionMembers.length ? splitMentions(trimmed, mentionMembers) : [{ text: trimmed, mention: false, id: undefined }])
    .map(segment => (segment.mention && segment.id !== undefined
      ? `<span data-mention="${segment.id}">${escapeHtml(segment.text)}</span>`
      : escapeHtml(segment.text)))
    .join('')
  return `<p>${html.replace(/\r\n?/g, '\n').replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>')}</p>`
}

const BLOCK_END = /<\/(?:p|li|h[1-6]|blockquote|pre|div)>|<br\s*\/?>|<hr\s*\/?>/gi

// The text rendering of a note (HTML or legacy text): block ends become line
// breaks, tags and entities are gone. For clamp detection, excerpts, copy,
// aria-labels, counters and the emptiness check. Never rendered as HTML.
export const plainText = (value: string | null | undefined): string => {
  if (!value) return ''
  if (!looksLikeHtml(value)) return value
  const doc = new DOMParser().parseFromString(value.replace(BLOCK_END, '$&\n'), 'text/html')
  return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
}

// True for '', whitespace, `<p></p>` and `<p><br></p>`: no text at all.
export const isRichEmpty = (value: string | null | undefined): boolean => plainText(value).trim() === ''

export const richTextBytes = (html: string): number => new TextEncoder().encode(html).length

// The ids in `<span data-mention="12">` nodes, each once, in order.
export const mentionedIdsInHtml = (html: string): number[] => {
  const ids: number[] = []
  for (const match of html.matchAll(/data-mention\s*=\s*["']?(\d+)["']?/gi)) {
    const id = Number(match[1])
    if (!ids.includes(id)) ids.push(id)
  }
  return ids
}
