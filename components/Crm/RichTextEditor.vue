<template>
  <!-- The rich-text note box: toolbar (bold, italic, underline, strike,
  headings, lists, quote, code, link, clear, undo/redo) and @mentions, with
  the Input* label/rules/error behaviour. TipTap is large, so the real editor
  (RichTextEditorCore.vue) is loaded on first use and a skeleton holds the
  space meanwhile; pages without a note box never download it. Props are the
  core's: see RichTextEditorCore.vue. Use CrmRichText to show a saved note.
  See biz_spec/design-system.md "Rich text notes". -->
  <component :is="Core" v-if="Core" ref="inner" v-bind="coreProps" />
  <div v-else :class="$attrs.class">
    <div v-if="label" class="mb-1 text-sm">{{ label }}<span v-if="rules.includes('required')" class="text-(--color-danger-text)">*</span></div>
    <template v-if="failed">
      <p class="text-sm text-(--color-gray)" role="alert">
        {{ t('crm.components.richTextEditor.loadFailed') }}
        <UButton size="xs" variant="link" :label="t('crm.components.richTextEditor.retry')" @click="load" />
      </p>
    </template>
    <USkeleton v-else class="w-full rounded-md" :style="{ height: `${(Number(rows) || 4) * 1.5 + 3}rem` }" :data-cy="dataCy ? `${dataCy}-loading` : undefined" aria-busy="true" />
  </div>
</template>

<script lang="ts">
import type { Component } from 'vue'
</script>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Loaded once per session; later mounts are instant.
let cachedCore: Component | null = null

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<{
  label?: string
  rules?: string
  rows?: string
  compact?: boolean
  dataCy?: string
}>(), { label: '', rules: '', rows: '4', compact: false, dataCy: '' })

const { t } = useI18n()
const attrs = useAttrs()

const Core = shallowRef<Component | null>(cachedCore)
const failed = ref(false)
const inner = ref<{ focus: () => void } | null>(null)
let pendingFocus = false

const load = async () => {
  failed.value = false
  try {
    cachedCore ??= markRaw((await import('./RichTextEditorCore.vue')).default as Component)
    Core.value = cachedCore
  } catch {
    failed.value = true
  }
}
if (!Core.value) load()

const coreProps = computed(() => ({ ...attrs, label: props.label, rules: props.rules, rows: props.rows, compact: props.compact, dataCy: props.dataCy }))

watch(inner, (instance) => {
  if (instance && pendingFocus) {
    pendingFocus = false
    instance.focus()
  }
})

defineExpose({
  focus: () => {
    if (inner.value) inner.value.focus()
    else pendingFocus = true
  },
})
</script>
