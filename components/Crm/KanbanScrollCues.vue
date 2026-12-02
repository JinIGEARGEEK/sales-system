<template>
  <!-- Edge cues (md+) for a sideways-scrolling Kanban board: while more
  lanes sit off-screen on a side, that edge gets a soft primary-tinted fade
  and a round arrow button that scrolls a screen's width along, so the board
  reads as "there's more this way". Sits inside a `relative` wrapper around
  the scroller; state comes from useScrollCues. -->
  <div
    v-for="side in (['left', 'right'] as const)"
    :key="side"
    class="pointer-events-none absolute inset-y-0 z-10 hidden w-20 items-center transition-opacity duration-200 md:flex"
    :class="[
      side === 'left' ? 'left-0 justify-start rounded-l-xl bg-linear-to-r pl-1' : 'right-0 justify-end rounded-r-xl bg-linear-to-l pr-1',
      'from-(--color-primary)/15 via-(--color-primary)/5 to-transparent',
      canScroll[side] ? 'opacity-100' : 'opacity-0',
    ]"
    :data-cy="`${dataCy}-scroll-cue-${side}`"
    :aria-hidden="!canScroll[side]"
  >
    <UButton
      :icon="side === 'left' ? 'material-symbols:chevron-left' : 'material-symbols:chevron-right'"
      color="neutral"
      variant="solid"
      size="lg"
      class="pointer-events-auto rounded-full bg-white text-(--color-primary) shadow-lg ring-1 ring-(--color-primary)/20 hover:bg-white"
      :class="canScroll[side] ? '' : 'invisible'"
      :aria-label="t(side === 'left' ? 'global.scrollLeftLanes' : 'global.scrollRightLanes')"
      :tabindex="canScroll[side] ? 0 : -1"
      :data-cy="`${dataCy}-scroll-${side}`"
      @click="emit('scroll', side)"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ScrollCueSide } from '~/composables/utils/useScrollCues'

withDefaults(defineProps<{
  canScroll: Record<ScrollCueSide, boolean>
  // Prefix for the data-cy hooks: `<prefix>-scroll-cue-left`, `<prefix>-scroll-right`, …
  dataCy?: string
}>(), { dataCy: 'kanban' })

const emit = defineEmits<{ scroll: [side: ScrollCueSide] }>()

const { t } = useI18n()
</script>
