<template>
  <!-- An InputTextarea with @mention suggestions (FR-CRM-034). Typing "@"
  offers teammates; picking one writes "@First Last " into the note. The
  ids to notify are derived from the text at save time (mentionedIdsIn), so
  a mention deleted before saving notifies nobody — see useMentions.ts. -->
  <div
    ref="rootRef"
    class="relative"
    @input="refresh"
    @click="refresh"
    @keyup="onKeyup"
    @keydown="onKeydown"
    @focusout="onFocusout"
  >
    <InputTextarea
      :model-value="modelValue"
      :label="label"
      :name="name"
      :rules="rules"
      :placeholder="placeholder"
      :rows="rows"
      :data-cy="dataCy"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <ul
      v-if="suggestionsOpen"
      :id="listboxId"
      role="listbox"
      :aria-label="t('crm.components.mentionTextarea.suggestions')"
      class="absolute left-0 z-30 mt-1 max-h-56 w-72 max-w-full overflow-y-auto rounded-md bg-white py-1 shadow-lg ring-1 ring-(--color-card-border)"
      data-cy="mention-suggestions"
    >
      <li
        v-for="(member, index) in candidates"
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
    <p v-if="hint" class="mt-1 text-xs text-(--color-gray)" data-cy="mention-hint">
      <template v-if="mentionedNames.length">
        {{ t('crm.components.mentionTextarea.mentioned', { names: mentionedNames.join(', ') }) }}
      </template>
      <template v-else>
        {{ t('crm.components.mentionTextarea.hint') }}
      </template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  modelValue: string
  label?: string
  name?: string
  rules?: string
  placeholder?: string
  rows?: string
  dataCy?: string
  // The "type @ to mention" line under the box (off while an inline
  // composer is folded).
  hint?: boolean
}>(), {
  label: '',
  name: '',
  rules: '',
  placeholder: '',
  rows: '10',
  dataCy: '',
  hint: true,
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const { t } = useI18n()
const teamMembersStore = useTeamMembersStore()
const userStore = useUserStore()

const listboxId = useId()
const rootRef = ref<HTMLElement | null>(null)
const query = ref<{ start: number, query: string } | null>(null)
const activeIndex = ref(0)

// Anyone active can be mentioned (Production too — they read Projects'
// activity), except yourself: the API never notifies the author.
const mentionable = computed(() => teamMembersStore.items.filter(m => m.id !== userStore.id))
const candidates = computed(() => (query.value ? filterMentionCandidates(mentionable.value, query.value.query) : []))
const suggestionsOpen = computed(() => candidates.value.length > 0)
const mentionedNames = computed(() => {
  const ids = mentionedIdsIn(props.modelValue, mentionable.value)
  return ids.map(id => teamMembersStore.items.find(m => m.id === id)?.name ?? '').filter(Boolean)
})

onMounted(() => {
  // The picker needs the team list; a failed load just means no
  // suggestions (the note still saves), so it isn't worth a toast.
  if (!teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
})

const textarea = () => rootRef.value?.querySelector('textarea') ?? null

const refresh = () => {
  const el = textarea()
  if (!el || document.activeElement !== el) {
    query.value = null
    return
  }
  const next = findMentionQuery(el.value, el.selectionStart ?? el.value.length)
  if (next?.start !== query.value?.start || next?.query !== query.value?.query) activeIndex.value = 0
  query.value = next
}

const close = () => { query.value = null }

const pick = (member: TeamMember) => {
  const el = textarea()
  if (!el || !query.value) return
  const caret = el.selectionStart ?? el.value.length
  const result = insertMention(el.value, query.value.start, caret, member.name)
  emit('update:modelValue', result.text)
  close()
  nextTick(() => {
    el.focus()
    el.setSelectionRange(result.caret, result.caret)
  })
}

// Arrow keys/Enter/Tab drive the open list instead of the textarea.
const onKeydown = (event: KeyboardEvent) => {
  if (!suggestionsOpen.value) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    const step = event.key === 'ArrowDown' ? 1 : -1
    activeIndex.value = (activeIndex.value + step + candidates.value.length) % candidates.value.length
  }
  else if (event.key === 'Enter' || event.key === 'Tab') {
    const member = candidates.value[activeIndex.value]
    if (member) {
      event.preventDefault()
      pick(member)
    }
  }
}

// Caret moves (arrows, Home/End) can leave or enter a mention.
const onKeyup = (event: KeyboardEvent) => {
  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) refresh()
}

const onFocusout = () => close()

// Esc closes the suggestions, not the dialog around them: the modal's own
// Esc handler listens on the document in the capture phase, so this one
// runs before it, on the window.
const onEscapeCapture = (event: KeyboardEvent) => {
  if (event.key !== 'Escape' || !suggestionsOpen.value) return
  event.stopPropagation()
  event.preventDefault()
  close()
}
onMounted(() => window.addEventListener('keydown', onEscapeCapture, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onEscapeCapture, true))

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase()
</script>
