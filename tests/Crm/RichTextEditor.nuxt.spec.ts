import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import { nextTick, defineComponent, h, ref, type Component } from 'vue'
import { UApp } from '#components'
import RichTextEditorCore from '~/components/Crm/RichTextEditorCore.vue'

// See tests/Crm/RichText.nuxt.spec.ts: sanitize on jsdom, not happy-dom.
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

const members: TeamMember[] = [
  { id: 1, name: 'Me Myself', email: 'me@example.com', role: 'Sales Rep' },
  { id: 2, name: 'Ann Lee', email: 'ann@example.com', role: 'Sales Manager' },
]

// Tooltips need Nuxt UI's provider: mount inside <UApp>, as the app does.
type Handle = { editor: import('@tiptap/vue-3').Editor }
const mountWith = async (initial: string, extra: Record<string, unknown> = {}) => {
  const value = ref(initial)
  const emitted: Array<[string, unknown[]]> = []
  const core = ref<Handle | null>(null)
  const Harness = defineComponent({
    render: () => h(UApp as unknown as Component, null, () => h(RichTextEditorCore, {
      ref: core,
      modelValue: value.value,
      name: 'notes',
      dataCy: 'note-editor',
      ...extra,
      'onUpdate:modelValue': (next: string) => { value.value = next },
      'onUpdate:mentionedIds': (ids: number[]) => emitted.push(['mentionedIds', ids]),
    })),
  })
  const wrapper = await mountSuspended(Harness, { attachTo: document.body })
  return { wrapper, value, core, emitted }
}

describe('CrmRichTextEditor', () => {
  beforeEach(() => {
    useTeamMembersStore().items = members
    useUserStore().id = 1
  })

  it('has a labelled toolbar with an icon-only, pressable button per format', async () => {
    const { wrapper } = await mountWith('')
    const toolbar = wrapper.find('[role="toolbar"]')
    expect(toolbar.exists()).toBe(true)
    for (const key of ['bold', 'italic', 'underline', 'strike', 'bulletList', 'orderedList', 'blockquote', 'code', 'clear', 'undo', 'redo']) {
      const button = toolbar.find(`[data-cy="rich-text-${key}"]`)
      expect(button.exists(), key).toBe(true)
      expect(button.attributes('aria-label'), key).toBeTruthy()
    }
    expect(toolbar.find('[data-cy="rich-text-heading"]').exists()).toBe(true)
    expect(toolbar.find('[data-cy="rich-text-link"]').exists()).toBe(true)
    // One tab stop in the toolbar.
    expect(toolbar.findAll('[data-tool]').filter(b => b.attributes('tabindex') === '0')).toHaveLength(1)
    wrapper.unmount()
  })

  it('emits sanitized HTML, and \'\' (never <p></p>) when there is no text', async () => {
    const { wrapper, value, core } = await mountWith('')
    const editor = core.value!.editor
    editor.commands.insertContent('hello')
    await nextTick()
    expect(value.value).toBe('<p>hello</p>')

    editor.chain().selectAll().toggleBold().run()
    await nextTick()
    expect(value.value).toBe('<p><strong>hello</strong></p>')
    expect(wrapper.find('[data-cy="rich-text-bold"]').attributes('aria-pressed')).toBe('true')

    editor.commands.clearContent(true)
    await nextTick()
    expect(value.value).toBe('')
    wrapper.unmount()
  })

  it('writes lists, and loads a legacy plain-text value as paragraphs', async () => {
    const { wrapper, value, core } = await mountWith('first\nsecond\n\nthird')
    const editor = core.value!.editor
    expect(editor.getHTML()).toBe('<p>first<br>second</p><p>third</p>')
    editor.chain().selectAll().toggleOrderedList().run()
    expect(value.value).toContain('<ol>')
    editor.chain().selectAll().toggleBulletList().run()
    expect(value.value).toContain('<ul>')
    wrapper.unmount()
  })

  it('follows an outside change to the value (a form reset)', async () => {
    const { wrapper, value, core } = await mountWith('<p>draft</p>')
    expect(core.value!.editor.getText()).toBe('draft')
    value.value = ''
    await nextTick()
    expect(core.value!.editor.getText()).toBe('')
    wrapper.unmount()
  })

  it('serializes a mention as <span data-mention> and reports the ids', async () => {
    const { wrapper, value, core, emitted } = await mountWith('')
    core.value!.editor.commands.insertContent([{ type: 'text', text: 'cc ' }, { type: 'mention', attrs: { id: '2', label: 'Ann Lee' } }])
    await nextTick()
    expect(value.value).toBe('<p>cc <span data-mention="2">@Ann Lee</span></p>')
    expect(emitted.at(-1)).toEqual(['mentionedIds', [2]])
    expect(mentionedIdsIn(value.value, members)).toEqual([2])
    expect(wrapper.find('[data-cy="mention-hint"]').text()).toBe('crm.components.richTextEditor.mentioned')
    wrapper.unmount()
  })

  it('offers matching teammates after "@", never the author', async () => {
    const { wrapper, core } = await mountWith('')
    core.value!.editor.commands.focus()
    core.value!.editor.commands.insertContent('ask @')
    // The suggestion's items resolve asynchronously.
    await vi.waitFor(() => expect(wrapper.find('[data-cy="mention-suggestions"]').exists()).toBe(true))
    const options = wrapper.findAll('[data-cy="mention-option"]').map(o => o.find('[data-cy="mention-option-name"]').text())
    expect(options).toEqual(['Ann Lee'])
    expect(wrapper.find('[role="listbox"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('does not open for an email address', async () => {
    const { wrapper, core } = await mountWith('')
    core.value!.editor.commands.focus()
    core.value!.editor.commands.insertContent('mail ann@')
    await new Promise(resolve => setTimeout(resolve, 50))
    expect(wrapper.find('[data-cy="mention-suggestions"]').exists()).toBe(false)
    expect(wrapper.find('[data-cy="mention-hint"]').text()).toBe('crm.components.richTextEditor.hint')
    wrapper.unmount()
  })

  it('shows the plain-text counter when a limit is set', async () => {
    const { wrapper } = await mountWith('<p>hello</p>', { maxChars: 10 })
    expect(wrapper.find('[data-cy="rich-text-counter"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
