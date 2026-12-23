<template>
  <!-- A capped, vertically scrolling list inside a dashboard card. While more
  rows sit above or below, that edge fades out, so a cut-off row reads as
  "scroll for more" instead of a clipping glitch. The mask is on the scroller
  itself, so it works on any card background and never blocks a click. -->
  <div
    ref="scroller"
    class="overflow-y-auto overscroll-y-auto scrollbar-thin"
    :style="{ maskImage }"
    @scroll.passive="update"
  >
    <div ref="content">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
const scroller = ref<HTMLElement | null>(null)
const content = ref<HTMLElement | null>(null)
const more = reactive({ above: false, below: false })

const FADE = '2.5rem'
const maskImage = computed(() => more.above || more.below
  ? `linear-gradient(to bottom, ${more.above ? 'transparent' : '#000'}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${more.below ? 'transparent' : '#000'})`
  : 'none')

// 1px slack for sub-pixel heights.
const update = () => {
  const el = scroller.value
  if (!el) return
  more.above = el.scrollTop > 1
  more.below = el.scrollTop + el.clientHeight < el.scrollHeight - 1
}

// The content is observed too: a filter change adds or removes rows without
// resizing the capped scroller.
let observer: ResizeObserver | undefined
onMounted(() => {
  update()
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(update)
  if (scroller.value) observer.observe(scroller.value)
  if (content.value) observer.observe(content.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>
