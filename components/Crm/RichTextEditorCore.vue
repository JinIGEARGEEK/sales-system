<template>
  <!-- The rich-text note box (TipTap): bold, italic, underline, strike,
  headings, lists, quote, code, links, clear, undo/redo, and @mentions of
  teammates. Never imported directly: CrmRichTextEditor loads this file on
  demand so TipTap stays out of the main bundle. The value is sanitized HTML
  ('' when there is no text, never `<p></p>`) so Vee-Validate's `required`
  works; the mentioned ids come from `update:mentionedIds` (or
  mentionedIdsIn(html, members)). -->
  <InputFormField
    :model-value="modelValue"
    :name="name"
    :rules="fieldRules"
    :label="label"
    :data-cy="dataCy"
  >
    <template #default="{ errors, errorId }">
      <!-- Mirrors the field's error state onto the editable (aria-invalid). -->
      <template v-if="markInvalid(errors.length > 0)" />
      <div ref="rootRef" class="relative" @focusin="hasFocus = true" @focusout="onFocusout">
        <div
          class="overflow-hidden rounded-md bg-white ring-1 transition-shadow focus-within:ring-2"
          :class="[
            errors.length ? 'ring-(--color-danger-text) focus-within:ring-(--color-danger-text)' : 'ring-(--color-card-border) focus-within:ring-(--color-primary)',
            disabled ? 'opacity-60' : '',
          ]"
        >
          <div
            v-if="showToolbar"
            role="toolbar"
            :aria-label="t('crm.components.richTextEditor.toolbar')"
            aria-orientation="horizontal"
            class="flex flex-wrap items-center gap-0.5 border-b border-(--color-light-gray-2) bg-(--color-light-gray-1) px-1.5 py-1"
            data-cy="rich-text-toolbar"
            @keydown="onToolbarKeydown"
            @focusin="onToolbarFocusin"
          >
            <template v-for="tool in tools" :key="tool.key">
              <span v-if="tool.kind === 'separator'" class="mx-1 h-4 w-px bg-(--color-light-gray-2)" aria-hidden="true" />

              <UTooltip v-else-if="tool.kind === 'heading'" :text="tool.label" :delay-duration="0">
                <UDropdownMenu :items="headingItems" :content="{ align: 'start', onCloseAutoFocus: keepEditorFocus }">
                  <UButton
                    icon="material-symbols:title"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :class="headingActive ? 'bg-(--color-primary-bg)' : ''"
                    :aria-label="tool.label"
                    :aria-pressed="headingActive"
                    :tabindex="tabindexFor(tool.key)"
                    :disabled="disabled"
                    data-tool="heading"
                    data-cy="rich-text-heading"
                    @mousedown="keepFocus"
                  />
                </UDropdownMenu>
              </UTooltip>

              <UTooltip v-else-if="tool.kind === 'link'" :text="tool.label" :delay-duration="0">
                <UPopover v-model:open="linkOpen" :content="{ align: 'start', onCloseAutoFocus: keepEditorFocus }">
                  <UButton
                    icon="material-symbols:link"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    :class="linkActive ? 'bg-(--color-primary-bg)' : ''"
                    :aria-label="tool.label"
                    :aria-pressed="linkActive"
                    :tabindex="tabindexFor(tool.key)"
                    :disabled="disabled"
                    data-tool="link"
                    data-cy="rich-text-link"
                    @mousedown="keepFocus"
                  />
                  <template #content>
                    <div class="flex w-72 max-w-[90vw] flex-col gap-2 p-3" data-cy="rich-text-link-form">
                      <label class="text-sm" :for="linkInputId">{{ t('crm.components.richTextEditor.linkUrl') }}</label>
                      <UInput
                        :id="linkInputId"
                        ref="linkInput"
                        v-model="linkUrl"
                        size="sm"
                        :placeholder="t('crm.components.richTextEditor.linkPlaceholder')"
                        :aria-invalid="!!linkError"
                        data-cy="rich-text-link-url"
                        @keydown.enter.prevent="applyLink"
                      />
                      <p v-if="linkError" class="text-xs text-(--color-danger-text)" role="alert" data-cy="rich-text-link-error">{{ linkError }}</p>
                      <div class="flex flex-wrap justify-end gap-2">
                        <UButton v-if="linkActive" size="xs" color="neutral" variant="ghost" :label="t('crm.components.richTextEditor.linkRemove')" data-cy="rich-text-link-remove" @click="removeLink" />
                        <UButton size="xs" color="neutral" variant="outline" :label="t('crm.components.richTextEditor.linkCancel')" @click="closeLink" />
                        <UButton size="xs" color="primary" :label="t('crm.components.richTextEditor.linkApply')" data-cy="rich-text-link-apply" @click="applyLink" />
                      </div>
                    </div>
                  </template>
                </UPopover>
              </UTooltip>

              <UTooltip v-else :text="tool.label" :delay-duration="0">
                <UButton
                  :icon="tool.icon"
                  color="neutral"
                  variant="ghost"
                  size="xs"
                  :class="tool.pressed?.() ? 'bg-(--color-primary-bg)' : ''"
                  :aria-label="tool.label"
                  :aria-pressed="tool.pressed ? tool.pressed() : undefined"
                  :tabindex="tabindexFor(tool.key)"
                  :disabled="disabled || tool.disabled?.()"
                  :data-tool="tool.key"
                  :data-cy="`rich-text-${tool.key}`"
                  @mousedown="keepFocus"
                  @click="tool.run?.()"
                />
              </UTooltip>
            </template>
          </div>

          <EditorContent :editor="editor" class="max-h-80 overflow-y-auto" />
        </div>

        <ul
          v-if="suggestionsOpen && suggestion"
          :id="listboxId"
          role="listbox"
          :aria-label="t('crm.components.richTextEditor.suggestions')"
          class="absolute z-30 max-h-56 w-72 max-w-full overflow-y-auto rounded-md bg-white py-1 shadow-lg ring-1 ring-(--color-card-border)"
          :style="{ left: `${suggestion.left}px`, top: `${suggestion.top}px` }"
          data-cy="mention-suggestions"
        >
          <li
            v-for="(member, index) in suggestion.items"
            :id="`${listboxId}-${member.id}`"
            :key="member.id"
            role="option"
            :aria-selected="index === activeIndex"
            class="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm"
            :class="index === activeIndex ? 'bg-(--color-primary-bg) text-(--color-primary)' : 'hover:bg-(--color-light-gray-1)'"
            data-cy="mention-option"
            @mousedown.prevent="pick(member)"
            @mouseenter="activeIndex = index"
          >
            <UAvatar :text="initials(member.name)" size="2xs" aria-hidden="true" />
            <span class="truncate" data-cy="mention-option-name">{{ member.name }}</span>
          </li>
        </ul>

        <div class="mt-1 flex items-start justify-between gap-3">
          <p v-if="errors.length" :id="errorId" class="text-xs text-(--color-danger-text)" :data-cy="`error-input-${dataCy}`">{{ errors[0] }}</p>
          <p v-else-if="hint && mentions" class="text-xs text-(--color-gray)" data-cy="mention-hint">
            <template v-if="mentionedNames.length">
              {{ t('crm.components.richTextEditor.mentioned', { names: mentionedNames.join(', ') }) }}
            </template>
            <template v-else>
              {{ t('crm.components.richTextEditor.hint') }}
            </template>
          </p>
          <span v-else />
          <span
            v-if="maxChars"
            class="shrink-0 text-xs"
            :class="charCount > maxChars ? 'text-(--color-danger-text)' : 'text-(--color-dark-gray)'"
            data-cy="rich-text-counter"
          >{{ t('crm.components.richTextEditor.counter', { count: charCount, max: maxChars }) }}</span>
        </div>
      </div>
    </template>

    <!-- The error and hint sit under the box together with the counter. -->
    <template #footer>
      <span />
    </template>
  </InputFormField>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { EditorContent, Extension, useEditor, mergeAttributes } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import Mention, { type MentionNodeAttrs } from '@tiptap/extension-mention'
import { exitSuggestion, type SuggestionProps } from '@tiptap/suggestion'
import { PluginKey } from '@tiptap/pm/state'

const props = withDefaults(defineProps<{
  modelValue?: string
  label?: string
  name?: string
  rules?: string
  placeholder?: string
  // Visible lines of text before it scrolls (the box's min-height).
  rows?: string
  dataCy?: string
  disabled?: boolean
  // @mention suggestions (the Team Board and Activity boxes); off for a note
  // that notifies nobody.
  mentions?: boolean
  // A composer folded to a line: the toolbar only while the box has focus; the
  // height is still `rows`. Don't use it on a box next to a Save button: the
  // toolbar leaving on blur shifts the layout between mousedown and click.
  compact?: boolean
  // The "type @ to mention" line under the box.
  hint?: boolean
  // Plain-text limit shown as a counter and enforced as `rich_max`.
  maxChars?: number
  // The surrounding form saves on Ctrl/⌘ + Enter (a composer): the editor
  // leaves that key alone instead of inserting a line break (Shift + Enter
  // is the line break).
  submitShortcut?: boolean
}>(), {
  modelValue: '',
  label: '',
  name: '',
  rules: '',
  placeholder: '',
  rows: '4',
  dataCy: '',
  disabled: false,
  mentions: true,
  compact: false,
  hint: true,
  maxChars: undefined,
  submitShortcut: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'update:mentionedIds': [value: number[]]
}>()

const { t } = useI18n()
const teamMembersStore = useTeamMembersStore()
const userStore = useUserStore()

const listboxId = useId()
const linkInputId = useId()
const rootRef = ref<HTMLElement | null>(null)

const fieldRules = computed(() => [
  props.rules,
  props.maxChars ? `rich_max:${props.maxChars}` : '',
  'rich_bytes',
].filter(Boolean).join('|'))

const minHeight = computed(() => `${(Number(props.rows) || 4) * 1.5 + 1}rem`)

// ---- mentions -------------------------------------------------------------

// Anyone active can be mentioned (Operation too), except yourself: the API
// never notifies the author.
const mentionable = computed(() => teamMembersStore.items.filter(member => member.id !== userStore.id))
const mentionPluginKey = new PluginKey('richTextMention')

interface SuggestionState {
  items: TeamMember[]
  command: (attrs: MentionNodeAttrs) => void
  left: number
  top: number
}
const suggestion = ref<SuggestionState | null>(null)
const activeIndex = ref(0)
const suggestionsOpen = computed(() => !!suggestion.value?.items.length)

const placeSuggestion = (state: SuggestionProps<TeamMember, MentionNodeAttrs>) => {
  const root = rootRef.value?.getBoundingClientRect()
  const caret = state.clientRect?.()
  const left = root && caret ? Math.max(0, Math.min(caret.left - root.left, root.width - 288)) : 0
  const top = root && caret ? caret.bottom - root.top + 4 : 0
  if (state.items.map(item => item.id).join() !== suggestion.value?.items.map(item => item.id).join()) activeIndex.value = 0
  suggestion.value = { items: state.items, command: state.command, left, top }
}

const pick = (member: TeamMember) => suggestion.value?.command({ id: String(member.id), label: member.name.trim() })

// A mention is an atom node that serializes as
// <span data-mention="12">@First Last</span> (the API's allow-list).
const MentionChip = Mention.extend({
  addAttributes() {
    return {
      id: {
        default: null,
        parseHTML: (element: HTMLElement) => element.getAttribute('data-mention'),
        renderHTML: (attributes: Record<string, unknown>) => (attributes.id == null ? {} : { 'data-mention': String(attributes.id) }),
      },
      label: {
        default: null,
        parseHTML: (element: HTMLElement) => (element.textContent ?? '').replace(/^@/, ''),
        renderHTML: () => ({}),
      },
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-mention]' }]
  },
  renderHTML({ node, HTMLAttributes }) {
    return ['span', mergeAttributes(HTMLAttributes), `@${node.attrs.label ?? ''}`]
  },
  renderText({ node }) {
    return `@${node.attrs.label ?? ''}`
  },
})

// Swallows Ctrl/⌘ + Enter (HardBreak's default shortcut) so the form around the
// editor can save on it; the keydown still bubbles to the form.
const SubmitShortcut = Extension.create({
  name: 'submitShortcut',
  priority: 1000,
  addKeyboardShortcuts() {
    return { 'Mod-Enter': () => true }
  },
})

const mentionExtension = MentionChip.configure({
  suggestion: {
    char: '@',
    pluginKey: mentionPluginKey,
    allowSpaces: true,
    // An email address ("a@b.co") never opens the list: "@" must start the
    // text or follow whitespace, a bracket or a quote.
    allowedPrefixes: [' ', '(', '{', '"', '\'', '\u201C', '\u2018'],
    items: ({ query }: { query: string }) => (query.length > 40 ? [] : filterMentionCandidates(mentionable.value, query)),
    command: ({ editor: tiptap, range, props: attrs }) => {
      const after = tiptap.view.state.selection.$to.nodeAfter
      if (after?.text?.startsWith(' ')) range.to += 1
      tiptap.chain().focus().insertContentAt(range, [{ type: 'mention', attrs }, { type: 'text', text: ' ' }]).run()
    },
    render: () => ({
      onStart: (p: SuggestionProps<TeamMember, MentionNodeAttrs>) => placeSuggestion(p),
      onUpdate: (p: SuggestionProps<TeamMember, MentionNodeAttrs>) => placeSuggestion(p),
      onKeyDown: ({ event }: { event: KeyboardEvent }) => {
        const state = suggestion.value
        if (!state?.items.length) return false
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const step = event.key === 'ArrowDown' ? 1 : -1
          activeIndex.value = (activeIndex.value + step + state.items.length) % state.items.length
          return true
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          const member = state.items[activeIndex.value]
          if (member) pick(member)
          return true
        }
        return false
      },
      onExit: () => { suggestion.value = null },
    }),
  },
})

// Esc closes the suggestions, not the dialog around them: the modal's own Esc
// handler listens on the document in the capture phase, so this one runs
// before it, on the window.
const onEscapeCapture = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !suggestionsOpen.value) return
  event.stopPropagation()
  event.preventDefault()
  if (editor.value) exitSuggestion(editor.value.view, mentionPluginKey)
  suggestion.value = null
}
const onFocusout = (event: FocusEvent) => {
  // Leaving the box (not just the toolbar/list) closes the suggestions.
  if (!rootRef.value?.contains(event.relatedTarget as Node | null) && editor.value) {
    hasFocus.value = false
    exitSuggestion(editor.value.view, mentionPluginKey)
    suggestion.value = null
  }
}

// ---- the editor -----------------------------------------------------------

const toEditorHtml = (value: string) => richTextToSafeHtml(value, teamMembersStore.items)

const currentHtml = (tiptap: { getHTML: () => string }) => {
  const html = tiptap.getHTML()
  return isRichEmpty(html) ? '' : html
}

let lastEmitted = props.modelValue

const invalid = ref(false)
const markInvalid = (value: boolean) => {
  if (invalid.value !== value) nextTick(() => { invalid.value = value })
  return false
}

const ariaAttributes = computed(() => ({
  'aria-invalid': String(invalid.value),
  'role': 'textbox',
  'aria-multiline': 'true',
  'aria-label': props.label || props.placeholder || t('crm.components.richTextEditor.toolbar'),
  'aria-autocomplete': props.mentions ? 'list' : 'none',
  'aria-haspopup': props.mentions ? 'listbox' : 'false',
  'aria-expanded': String(suggestionsOpen.value),
  ...(suggestionsOpen.value && suggestion.value ? { 'aria-controls': listboxId, 'aria-activedescendant': `${listboxId}-${suggestion.value.items[activeIndex.value]?.id}` } : {}),
  ...(props.dataCy ? { 'data-cy': props.dataCy } : {}),
  'class': 'rich-text rich-text-editor px-3 py-2 text-base md:text-sm',
  'style': `min-height: ${minHeight.value}`,
}))

const editorProps = () => ({
  attributes: ariaAttributes.value as Record<string, string>,
  // Paste keeps only what the allow-list allows (no styles, images, classes).
  transformPastedHTML: (html: string) => sanitizeRichText(html),
})

const editor = useEditor({
  content: toEditorHtml(props.modelValue),
  editable: !props.disabled,
  extensions: [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      // No empty paragraph after a list or quote: it would be saved as <p></p>.
      trailingNode: false,
      link: {
        openOnClick: false,
        autolink: true,
        defaultProtocol: 'https',
        protocols: ['mailto', 'tel'],
        HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer nofollow', class: null },
        isAllowedUri: (url: string, ctx: { defaultValidate: (url: string) => boolean }) => ctx.defaultValidate(url) && RICH_TEXT_LINK_PATTERN.test(url.trim()),
      },
    }),
    Placeholder.configure({ placeholder: () => props.placeholder }),
    ...(props.mentions ? [mentionExtension] : []),
    ...(props.submitShortcut ? [SubmitShortcut] : []),
  ],
  editorProps: editorProps(),
  onUpdate: ({ editor: tiptap }) => {
    const html = currentHtml(tiptap)
    lastEmitted = html
    emit('update:modelValue', html)
    emit('update:mentionedIds', mentionedIdsInHtml(html))
  },
})

// An outside change (a form reset, a draft cleared after saving) replaces the
// document; what the editor itself just emitted doesn't loop back.
watch(() => props.modelValue, (value) => {
  if (!editor.value || value === lastEmitted) return
  lastEmitted = value
  editor.value.commands.setContent(toEditorHtml(value), { emitUpdate: false })
})
watch(() => props.disabled, disabled => editor.value?.setEditable(!disabled))
watch(ariaAttributes, () => editor.value?.setOptions({ editorProps: editorProps() }))

onMounted(() => {
  window.addEventListener('keydown', onEscapeCapture, true)
  // The picker needs the team list; a failed load just means no suggestions.
  if (props.mentions && !teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
})
onBeforeUnmount(() => window.removeEventListener('keydown', onEscapeCapture, true))

const charCount = computed(() => plainText(props.modelValue).length)
const mentionedNames = computed(() =>
  mentionedIdsIn(props.modelValue, mentionable.value)
    .map(id => teamMembersStore.items.find(member => member.id === id)?.name ?? '')
    .filter(Boolean))

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()

// ---- toolbar --------------------------------------------------------------

const hasFocus = ref(false)
const showToolbar = computed(() => !props.disabled && (!props.compact || hasFocus.value || linkOpen.value))

const mod = import.meta.client && /Mac|iPhone|iPad/.test(navigator.platform) ? '\u2318' : 'Ctrl+'
const withKey = (label: string, key?: string) => (key ? `${label} (${mod}${key})` : label)

interface Tool {
  key: string
  kind: 'button' | 'heading' | 'link' | 'separator'
  icon?: string
  label?: string
  pressed?: () => boolean
  disabled?: () => boolean
  run?: () => void
}

const chain = () => editor.value!.chain().focus()
const tools = computed<Tool[]>(() => [
  { key: 'bold', kind: 'button', icon: 'material-symbols:format-bold', label: withKey(t('crm.components.richTextEditor.bold'), 'B'), pressed: () => !!editor.value?.isActive('bold'), run: () => chain().toggleBold().run() },
  { key: 'italic', kind: 'button', icon: 'material-symbols:format-italic', label: withKey(t('crm.components.richTextEditor.italic'), 'I'), pressed: () => !!editor.value?.isActive('italic'), run: () => chain().toggleItalic().run() },
  { key: 'underline', kind: 'button', icon: 'material-symbols:format-underlined', label: withKey(t('crm.components.richTextEditor.underline'), 'U'), pressed: () => !!editor.value?.isActive('underline'), run: () => chain().toggleUnderline().run() },
  { key: 'strike', kind: 'button', icon: 'material-symbols:strikethrough-s', label: t('crm.components.richTextEditor.strike'), pressed: () => !!editor.value?.isActive('strike'), run: () => chain().toggleStrike().run() },
  { key: 'sep1', kind: 'separator' },
  { key: 'heading', kind: 'heading', label: t('crm.components.richTextEditor.heading') },
  { key: 'bulletList', kind: 'button', icon: 'material-symbols:format-list-bulleted', label: t('crm.components.richTextEditor.bulletList'), pressed: () => !!editor.value?.isActive('bulletList'), run: () => chain().toggleBulletList().run() },
  { key: 'orderedList', kind: 'button', icon: 'material-symbols:format-list-numbered', label: t('crm.components.richTextEditor.numberedList'), pressed: () => !!editor.value?.isActive('orderedList'), run: () => chain().toggleOrderedList().run() },
  { key: 'blockquote', kind: 'button', icon: 'material-symbols:format-quote', label: t('crm.components.richTextEditor.quote'), pressed: () => !!editor.value?.isActive('blockquote'), run: () => chain().toggleBlockquote().run() },
  { key: 'code', kind: 'button', icon: 'material-symbols:code', label: t('crm.components.richTextEditor.code'), pressed: () => !!editor.value?.isActive('code'), run: () => chain().toggleCode().run() },
  { key: 'link', kind: 'link', label: t('crm.components.richTextEditor.link') },
  { key: 'sep2', kind: 'separator' },
  { key: 'clear', kind: 'button', icon: 'material-symbols:format-clear', label: t('crm.components.richTextEditor.clear'), run: () => chain().unsetAllMarks().clearNodes().run() },
  { key: 'undo', kind: 'button', icon: 'material-symbols:undo', label: withKey(t('crm.components.richTextEditor.undo'), 'Z'), disabled: () => !editor.value?.can().undo(), run: () => chain().undo().run() },
  { key: 'redo', kind: 'button', icon: 'material-symbols:redo', label: t('crm.components.richTextEditor.redo'), disabled: () => !editor.value?.can().redo(), run: () => chain().redo().run() },
])

// A closing menu/popover must not pull focus back to its toolbar button: the
// command that just ran has put the caret back in the text.
const keepFocus = (event: MouseEvent) => { event.preventDefault() }
const keepEditorFocus = (event: Event) => event.preventDefault()

const headingActive = computed(() => !!editor.value?.isActive('heading'))
const headingItems = computed(() => [[
  { label: t('crm.components.richTextEditor.headingNormal'), icon: 'material-symbols:notes', onSelect: () => chain().setParagraph().run() },
  { label: t('crm.components.richTextEditor.heading2'), icon: 'material-symbols:format-h2', onSelect: () => chain().setHeading({ level: 2 }).run() },
  { label: t('crm.components.richTextEditor.heading3'), icon: 'material-symbols:format-h3', onSelect: () => chain().setHeading({ level: 3 }).run() },
]])

// Roving tabindex: the toolbar is one tab stop; arrows, Home and End move
// within it.
const focusable = tools.value.filter(tool => tool.kind !== 'separator').map(tool => tool.key)
const roving = ref(0)
const tabindexFor = (key: string) => (focusable.indexOf(key) === roving.value ? 0 : -1)
const toolButtons = (event: Event) =>
  Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-tool]'))
const onToolbarFocusin = (event: FocusEvent) => {
  const key = (event.target as HTMLElement).closest('[data-tool]')?.getAttribute('data-tool')
  if (key) roving.value = Math.max(0, focusable.indexOf(key))
}
const onToolbarKeydown = (event: KeyboardEvent) => {
  const buttons = toolButtons(event).filter(button => !(button as HTMLButtonElement).disabled)
  const index = buttons.indexOf((event.target as HTMLElement).closest('[data-tool]') as HTMLElement)
  if (index < 0) return
  let next = -1
  if (event.key === 'ArrowRight') next = (index + 1) % buttons.length
  else if (event.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length
  else if (event.key === 'Home') next = 0
  else if (event.key === 'End') next = buttons.length - 1
  if (next < 0) return
  event.preventDefault()
  buttons[next]?.focus()
}

// ---- link popover ---------------------------------------------------------

const linkOpen = ref(false)
const closeLink = () => { linkOpen.value = false }
const linkUrl = ref('')
const linkError = ref('')
const linkInput = ref<{ inputRef?: HTMLInputElement } | null>(null)
const linkActive = computed(() => !!editor.value?.isActive('link'))

watch(linkOpen, (open) => {
  if (!open) return
  linkError.value = ''
  linkUrl.value = (editor.value?.getAttributes('link').href as string | undefined) ?? ''
  nextTick(() => linkInput.value?.inputRef?.focus())
})

// "example.com" becomes https://example.com; an email or phone number gets
// its scheme; anything else must already start with an allowed scheme.
const normalizeUrl = (raw: string): string | null => {
  const value = raw.trim()
  if (!value) return null
  if (RICH_TEXT_LINK_PATTERN.test(value)) return value
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`
  if (/^\+?[\d\s()-]{6,}$/.test(value)) return `tel:${value.replace(/[\s()-]/g, '')}`
  if (/^[^\s:/]+\.[^\s:/]{2,}(?:[/?#]\S*)?$/.test(value)) return `https://${value}`
  return null
}

const applyLink = () => {
  const href = normalizeUrl(linkUrl.value)
  if (!href || !editor.value) {
    linkError.value = t('crm.components.richTextEditor.linkInvalid')
    return
  }
  const { empty } = editor.value.state.selection
  if (empty && !linkActive.value) {
    editor.value.chain().focus().insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] }).run()
  }
  else {
    editor.value.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }
  linkOpen.value = false
}

const removeLink = () => {
  editor.value?.chain().focus().extendMarkRange('link').unsetLink().run()
  linkOpen.value = false
}

defineExpose({ focus: () => editor.value?.commands.focus('end'), editor })
</script>
