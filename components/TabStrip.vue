<template>
  <!-- One-row UTabs that scrolls sideways when its tabs don't fit (CRM
       Settings' 8 tabs, a Deal's 7). The native scrollbar stays hidden, so
       the overflow needs its own cues: while tabs sit past an edge, that edge
       fades and gets a small arrow button; a vertical mouse wheel over the
       strip scrolls it sideways; the active tab is kept in view
       (useScrollActiveTabIntoView). `self-start` matters: UTabs centres its
       list, so a list wider than the strip spilled past the left edge too,
       where no scrolling reaches (the first tab was cut off). The tabs stay
       on one row rather than wrapping — the sliding active pill only moves
       horizontally. `:content="false"`: the pages render their own panels,
       and UTabs' empty content area (plus its gap) made the strip taller
       than the tab row, so the edge fades hung below it. -->
  <div class="relative">
    <div
      ref="scrollerRef"
      class="overflow-x-auto scrollbar-hide"
      :data-cy="dataCy"
      @scroll.passive="update"
      @wheel="onWheel"
    >
      <UTabs
        :model-value="modelValue"
        :items="items"
        :content="false"
        :ui="{ list: 'w-max min-w-full self-start', trigger: 'grow-0 shrink-0' }"
        @update:model-value="value => emit('update:modelValue', value)"
      />
    </div>
    <div
      v-for="side in (['left', 'right'] as const)"
      :key="side"
      class="pointer-events-none absolute inset-y-0 flex w-14 items-center transition-opacity duration-200"
      :class="[
        side === 'left' ? 'left-0 justify-start rounded-l-lg bg-linear-to-r pl-1' : 'right-0 justify-end rounded-r-lg bg-linear-to-l pr-1',
        'from-white via-white/85 to-transparent',
        canScroll[side] ? 'opacity-100' : 'opacity-0',
      ]"
      :aria-hidden="!canScroll[side]"
    >
      <UButton
        :icon="side === 'left' ? 'material-symbols:chevron-left' : 'material-symbols:chevron-right'"
        color="neutral"
        variant="outline"
        size="xs"
        class="pointer-events-auto rounded-full bg-white shadow-sm"
        :class="canScroll[side] ? '' : 'invisible'"
        :aria-label="t(side === 'left' ? 'global.scrollTabsLeft' : 'global.scrollTabsRight')"
        :tabindex="canScroll[side] ? 0 : -1"
        :data-cy="`${dataCy || 'tab-strip'}-scroll-${side}`"
        @click="scrollBy(side)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { TabsItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  modelValue: string | number | undefined
  items: TabsItem[]
  dataCy?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string | number] }>()

const { t } = useI18n()
const scrollerRef = useTemplateRef<HTMLElement>('scrollerRef')
const { canScroll, update, scrollBy } = useScrollCues(scrollerRef)
useScrollActiveTabIntoView(scrollerRef, () => props.modelValue)

// A mouse wheel only scrolls vertically; turn it sideways while the strip
// still has room that way, and let the page scroll once it hits an end.
const onWheel = (event: WheelEvent) => {
  const el = scrollerRef.value
  if (!el || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
  const { left, right } = scrollEdges(el)
  if ((event.deltaY < 0 && !left) || (event.deltaY > 0 && !right)) return
  event.preventDefault()
  el.scrollLeft += event.deltaY
}
</script>
