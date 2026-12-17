import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import RichText from '~/components/Crm/RichText.vue'

// happy-dom's NodeIterator breaks DOMPurify (see createRichTextSanitizer), so
// these specs sanitize on jsdom; the same allow-list and hooks run.
vi.mock('~/composables/utils/useRichTextSanitize', async (importOriginal) => {
  const actual = await importOriginal<typeof import('~/composables/utils/useRichTextSanitize')>()
  const text = await import('~/composables/utils/useRichText')
  const { JSDOM } = await import('jsdom')
  const sanitizeRichText = actual.createRichTextSanitizer(new JSDOM('').window as unknown as Window & typeof globalThis)
  return {
    ...actual,
    sanitizeRichText,
    richTextToSafeHtml: (value: string | null | undefined, members: Array<{ id: number, name: string }> = []) =>
      (value ? sanitizeRichText(text.looksLikeHtml(value) ? value : text.legacyTextToHtml(value, members)) : ''),
  }
})

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const body = (wrapper: Awaited<ReturnType<typeof mountSuspended>>) => wrapper.find('[data-cy="note"]')

describe('CrmRichText', () => {
  beforeEach(() => {
    useTeamMembersStore().items = [{ id: 2, name: 'Ann Lee', email: 'a@example.com', role: 'Sales Rep' }]
  })

  it('renders formatted HTML from the allow-list', async () => {
    const wrapper = await mountSuspended(RichText, { props: { html: '<p>Hi <strong>there</strong></p><ul><li>one</li></ul><ol><li>two</li></ol>', dataCy: 'note' } })
    expect(body(wrapper).find('strong').text()).toBe('there')
    expect(body(wrapper).findAll('ul > li')).toHaveLength(1)
    expect(body(wrapper).findAll('ol > li')).toHaveLength(1)
  })

  it('renders a script, an onerror image and a javascript link inert', async () => {
    const wrapper = await mountSuspended(RichText, {
      props: { html: '<p>x</p><script>window.__pwned = 1</script><img src="x" onerror="window.__pwned = 1"><a href="javascript:alert(1)" onclick="alert(2)">go</a><p style="color:red" onmouseover="alert(3)">y</p>', dataCy: 'note' },
    })
    const html = body(wrapper).html()
    expect(html).not.toMatch(/<script|<img|onerror|onclick|onmouseover|javascript:|style=/i)
    expect(body(wrapper).text()).toContain('go')
    const link = body(wrapper).find('a')
    expect(link.attributes('href')).toBeUndefined()
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer nofollow')
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined()
  })

  it('opens a safe link in a new tab', async () => {
    const wrapper = await mountSuspended(RichText, { props: { html: '<p><a href="https://example.com/a">site</a></p>', dataCy: 'note' } })
    const link = body(wrapper).find('a')
    expect(link.attributes('href')).toBe('https://example.com/a')
    expect(link.attributes('rel')).toBe('noopener noreferrer nofollow')
  })

  it('shows a legacy plain-text note escaped, with its line breaks', async () => {
    const wrapper = await mountSuspended(RichText, { props: { html: 'Line 1 3<4 & "quoted"\nLine 2\n\nSecond paragraph', dataCy: 'note' } })
    expect(body(wrapper).findAll('p')).toHaveLength(2)
    expect(body(wrapper).find('p br').exists()).toBe(true)
    expect(body(wrapper).text()).toContain('Line 1 3<4 & "quoted"')
  })

  it('highlights a legacy note\'s recorded mentions as chips, and an HTML note\'s own', async () => {
    const legacy = await mountSuspended(RichText, { props: { html: 'cc @Ann Lee please', mentionedUserIds: [2], dataCy: 'note' } })
    expect(body(legacy).find('span[data-mention="2"]').text()).toBe('@Ann Lee')

    const rich = await mountSuspended(RichText, { props: { html: '<p>cc <span data-mention="2">@Ann Lee</span> <span data-mention="x">@Bob</span></p>', dataCy: 'note' } })
    expect(body(rich).findAll('span[data-mention]')).toHaveLength(1)
  })

  it('renders nothing for an empty note', async () => {
    const wrapper = await mountSuspended(RichText, { props: { html: null, dataCy: 'note' } })
    expect(body(wrapper).text()).toBe('')
  })
})
