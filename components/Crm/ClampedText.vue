<template>
  <!-- Long text (an activity's meeting summary) shown as its first `lines`
       lines; "Show more" expands it in place, "Show less" folds it back.
       The toggle appears only when the text really is longer — measured
       (scrollHeight past the clamped height) rather than guessed from a
       character count, so line breaks and Thai text count correctly. -->
  <div>
    <div
      ref="body"
      :class="expanded ? '' : CLAMP[lines]"
    >
      <slot />
    </div>
    <button
      v-if="overflowing || expanded"
      type="button"
      class="mt-1 flex cursor-pointer items-center gap-0.5 text-xs text-(--color-primary) hover:underline"
      :aria-expanded="expanded"
      data-cy="clamped-text-toggle"
      @click="expanded = !expanded"
    >
      {{ expanded ? t('crm.components.clampedText.showLess') : t('crm.components.clampedText.showMore') }}
      <UIcon :name="expanded ? 'material-symbols:keyboard-arrow-up' : 'material-symbols:keyboard-arrow-down'" class="size-4" />
    </button>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

type Lines = 2 | 3 | 4 | 5 | 6
withDefaults(defineProps<{ lines?: Lines }>(), { lines: 4 })

// Spelled out so Tailwind sees each class.
const CLAMP: Record<Lines, string> = {
  2: 'line-clamp-2', 3: 'line-clamp-3', 4: 'line-clamp-4', 5: 'line-clamp-5', 6: 'line-clamp-6',
}

const { t } = useI18n()
const body = useTemplateRef<HTMLElement>('body')
const expanded = ref(false)
const overflowing = ref(false)

const measure = () => {
  const el = body.value
  if (!el || expanded.value) return
  overflowing.value = el.scrollHeight > el.clientHeight + 1
}

// Re-measured when the width changes (a narrower column wraps more lines).
let observer: ResizeObserver | undefined
onMounted(() => {
  measure()
  if (typeof ResizeObserver !== 'undefined' && body.value) {
    observer = new ResizeObserver(measure)
    observer.observe(body.value)
  }
})
onUpdated(measure)
onBeforeUnmount(() => observer?.disconnect())
</script>
