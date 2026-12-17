import DOMPurify from 'dompurify'

// Sanitizing for CrmRichText and the editor (defense in depth: the API
// sanitizes on write with the same allow-list). Kept apart from
// useRichText.ts so DOMPurify only loads with a note box or a note display.

// One sanitizer per DOM window. The app uses the browser's; the unit tests
// build one on jsdom, because happy-dom's NodeIterator doesn't adjust for
// removed nodes, so DOMPurify skips the sibling after every element it drops.
export const createRichTextSanitizer = (win: Window & typeof globalThis) => {
  const instance = DOMPurify(win)
  instance.addHook('afterSanitizeAttributes', (node) => {
    const element = node as Element
    const name = element.nodeName.toLowerCase()
    if (name === 'a') {
      // Browsers ignore control characters and spaces inside a scheme.
      const href = Array.from(element.getAttribute('href') ?? '').filter(char => char.charCodeAt(0) > 32).join('')
      if (!RICH_TEXT_LINK_PATTERN.test(href)) element.removeAttribute('href')
      element.setAttribute('target', '_blank')
      element.setAttribute('rel', 'noopener noreferrer nofollow')
    }
    else {
      element.removeAttribute('href')
      element.removeAttribute('target')
      element.removeAttribute('rel')
    }
    const mention = element.getAttribute('data-mention')
    if (mention !== null && (name !== 'span' || !/^\d+$/.test(mention))) element.removeAttribute('data-mention')
  })
  // HTML reduced to the allow-list. Returns a string, never a node.
  return (html: string): string => instance.sanitize(html, {
    ALLOWED_TAGS: [...RICH_TEXT_TAGS],
    ALLOWED_ATTR: [...RICH_TEXT_ATTRIBUTES],
    // DOMPurify checks every attribute outside its own safe list against the
    // URI pattern; a mention id isn't a URI (the hook below checks the digits).
    ADD_URI_SAFE_ATTR: ['data-mention'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    ALLOWED_URI_REGEXP: RICH_TEXT_LINK_PATTERN,
    RETURN_TRUSTED_TYPE: false,
  }) as string
}

let sanitizer: ((html: string) => string) | null = null
export const sanitizeRichText = (html: string): string => (sanitizer ??= createRichTextSanitizer(window))(html)

// Any stored note (HTML or legacy text) as safe HTML to render or load into
// the editor. `mentionMembers` only matters for legacy text.
export const richTextToSafeHtml = (value: string | null | undefined, mentionMembers: Array<{ id: number, name: string }> = []): string => {
  if (!value) return ''
  return sanitizeRichText(looksLikeHtml(value) ? value : legacyTextToHtml(value, mentionMembers))
}
