import { describe, it, expect } from 'vitest'
import { JSDOM } from 'jsdom'
import { createRichTextSanitizer, richTextToSafeHtml } from '~/composables/utils/useRichTextSanitize'

// jsdom, not the suite's happy-dom: see createRichTextSanitizer.
const sanitizeRichText = createRichTextSanitizer(new JSDOM('').window as unknown as Window & typeof globalThis)

describe('looksLikeHtml', () => {
  it('detects a tag-like "<a" or "</"', () => {
    expect(looksLikeHtml('<p>hi</p>')).toBe(true)
    expect(looksLikeHtml('hi<br>')).toBe(true)
    expect(looksLikeHtml('2 < 3 and 5 > 4')).toBe(false)
    expect(looksLikeHtml('plain\ntext')).toBe(false)
    expect(looksLikeHtml(null)).toBe(false)
  })
})

describe('plainText', () => {
  it('returns legacy text untouched', () => {
    expect(plainText('Called Ann\nthen Bob')).toBe('Called Ann\nthen Bob')
  })

  it('turns block ends into line breaks and drops tags and entities', () => {
    expect(plainText('<p>First <strong>line</strong></p><p>Second &amp; third</p>')).toBe('First line\nSecond & third')
    expect(plainText('<ul><li>One</li><li>Two</li></ul>')).toBe('One\nTwo')
    expect(plainText('a<br>b')).toBe('a\nb')
  })

  it('never runs a script or loads an image while reading', () => {
    expect(plainText('<p>ok</p><script>window.__pwned = 1</script><img src=x onerror="window.__pwned = 1">')).toBe('ok\nwindow.__pwned = 1')
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })
})

describe('isRichEmpty', () => {
  it.each(['', '   ', '<p></p>', '<p><br></p>', '<p> </p><p><br></p>', null, undefined])('%j is empty', (value) => {
    expect(isRichEmpty(value)).toBe(true)
  })

  it('is not empty with any text, even inside a mention or list', () => {
    expect(isRichEmpty('<p>x</p>')).toBe(false)
    expect(isRichEmpty('<ul><li>x</li></ul>')).toBe(false)
    expect(isRichEmpty('<p><span data-mention="2">@Ann</span></p>')).toBe(false)
  })
})

describe('legacyTextToHtml', () => {
  it('escapes, keeps line breaks and starts a paragraph at a blank line', () => {
    expect(legacyTextToHtml('a <b>x</b>\nline 2\n\nnext')).toBe('<p>a &lt;b&gt;x&lt;/b&gt;<br>line 2</p><p>next</p>')
    expect(legacyTextToHtml('  ')).toBe('')
  })

  it('wraps only the recorded mentions', () => {
    const html = legacyTextToHtml('Hi @Ann Lee and @Bob Stone', [{ id: 1, name: 'Ann Lee' }])
    expect(html).toBe('<p>Hi <span data-mention="1">@Ann Lee</span> and @Bob Stone</p>')
  })
})

describe('mentionedIdsInHtml / richTextBytes', () => {
  it('reads the ids once each', () => {
    expect(mentionedIdsInHtml('<span data-mention="3">@a</span><span data-mention="3">@a</span><span data-mention="x">@b</span>')).toEqual([3])
  })

  it('counts UTF-8 bytes of the stored HTML', () => {
    expect(richTextBytes('<p>สวัสดี</p>')).toBe(7 + 18)
  })
})

describe('sanitizeRichText', () => {
  it('keeps every allow-listed element', () => {
    const html = '<h2>T</h2><h3>S</h3><p>a<br>b <strong>b</strong><b>b</b><em>i</em><i>i</i><u>u</u><s>s</s><strike>s</strike><code>c</code></p><ul><li>x</li></ul><ol><li>y</li></ol><blockquote>q</blockquote><pre>p</pre><hr>'
    expect(sanitizeRichText(html)).toBe(html)
  })

  it('removes script, event handlers, iframes and forms with their content', () => {
    expect(sanitizeRichText('<p>hi</p><script>alert(1)</script>')).toBe('<p>hi</p>')
    expect(sanitizeRichText('<img src=x onerror=alert(1)>text')).toBe('text')
    expect(sanitizeRichText('<p onclick="alert(1)">x</p>')).toBe('<p>x</p>')
    expect(sanitizeRichText('<iframe src="https://evil.example"></iframe><form action="/x"><input name=a></form>y')).toBe('y')
    expect(sanitizeRichText('<svg onload=alert(1)><circle/></svg>z')).toBe('z')
  })

  it('drops style and class attributes', () => {
    expect(sanitizeRichText('<p style="position:fixed" class="x" id="y">x</p>')).toBe('<p>x</p>')
    expect(sanitizeRichText('<span style="color:red">x</span>')).toBe('<span>x</span>')
  })

  it('allows only http, https, mailto and tel links, and forces target and rel', () => {
    const rel = 'target="_blank" rel="noopener noreferrer nofollow"'
    expect(sanitizeRichText('<a href="https://a.example/x?y=1">l</a>')).toBe(`<a href="https://a.example/x?y=1" ${rel}>l</a>`)
    expect(sanitizeRichText('<a href="mailto:a@b.co">l</a>')).toContain('href="mailto:a@b.co"')
    expect(sanitizeRichText('<a href="tel:+66812345678">l</a>')).toContain('href="tel:+66812345678"')
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' java\tscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', '//evil.example', '/relative', 'ftp://x']) {
      const out = sanitizeRichText(`<a href="${bad}">l</a>`)
      expect(out, bad).not.toContain('href')
      expect(out, bad).toContain(rel)
    }
  })

  it('overrides a target or rel the author supplied, and strips them off non-links', () => {
    expect(sanitizeRichText('<a href="https://a.example" target="_self" rel="opener">l</a>'))
      .toBe('<a href="https://a.example" target="_blank" rel="noopener noreferrer nofollow">l</a>')
    expect(sanitizeRichText('<p target="_blank" rel="x" href="https://a.example">x</p>')).toBe('<p>x</p>')
  })

  it('keeps data-mention only on a span with digits', () => {
    expect(sanitizeRichText('<span data-mention="12">@Ann</span>')).toBe('<span data-mention="12">@Ann</span>')
    expect(sanitizeRichText('<span data-mention="12x">@Ann</span>')).toBe('<span>@Ann</span>')
    expect(sanitizeRichText('<span data-mention="javascript:1">@Ann</span>')).toBe('<span>@Ann</span>')
    expect(sanitizeRichText('<strong data-mention="12">x</strong>')).toBe('<strong>x</strong>')
    expect(sanitizeRichText('<p data-other="1" data-x="2">x</p>')).toBe('<p>x</p>')
  })

  it('handles mixed case and nested payloads', () => {
    expect(sanitizeRichText('<P><STRONG>ok</STRONG><SCRIPT>alert(1)</SCRIPT></P>')).toBe('<p><strong>ok</strong></p>')
    expect(sanitizeRichText('<p><a href="https://a.example"><img src=x onerror=alert(1)>go</a></p>')).toContain('>go</a>')
    expect(sanitizeRichText('<p><<script>script>alert(1)<</script>/script></p>')).not.toMatch(/<script/i)
    expect(sanitizeRichText('<div><section><p>kept text</p></section></div>')).toBe('<p>kept text</p>')
    expect(sanitizeRichText('<math><mi xlink:href="javascript:alert(1)">x</mi></math>')).not.toContain('javascript')
  })
})

describe('richTextToSafeHtml', () => {
  it('returns nothing for an empty note', () => {
    expect(richTextToSafeHtml('')).toBe('')
    expect(richTextToSafeHtml(null)).toBe('')
  })
})
