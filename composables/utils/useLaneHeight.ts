import type { MaybeRefOrGetter } from 'vue'

/**
 * Height for Kanban lanes (Deals/Potential Customers boards, Overview
 * Pipeline) so the whole board fits on screen: the space from the lanes' top
 * edge (measured as if the page were scrolled to the top) down to the bottom
 * of the viewport, minus `bottomGap` (whatever padding sits below the lanes),
 * clamped to [min, max]. On a short screen it stops at `min` and the page
 * scrolls; on a tall one it stops at `max`.
 *
 * Returns a CSS length for a `--lane-h` custom property, so a lane can opt in
 * from md up only (`md:h-(--lane-h)`) and stay auto-height on phones.
 */
export const useLaneHeight = (
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  { min = 360, max = 575, bottomGap = 28 }: { min?: number, max?: number, bottomGap?: number } = {},
) => {
  const height = ref(max)

  const scrollParent = (el: HTMLElement): HTMLElement | null => {
    for (let node = el.parentElement; node; node = node.parentElement) {
      const { overflowY } = getComputedStyle(node)
      if (overflowY === 'auto' || overflowY === 'scroll') return node
    }
    return null
  }

  const update = () => {
    const el = toValue(target)
    if (!el) return
    const top = el.getBoundingClientRect().top + (scrollParent(el)?.scrollTop ?? window.scrollY)
    const available = Math.floor(window.innerHeight - top - bottomGap)
    height.value = Math.min(max, Math.max(min, available))
  }

  // Content above the board can change height (a banner, filters wrapping),
  // so re-measure when the page content resizes, not only the window.
  let observer: ResizeObserver | undefined
  onMounted(() => {
    nextTick(update)
    window.addEventListener('resize', update)
    const el = toValue(target)
    const parent = el ? scrollParent(el) : null
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => update())
      for (const child of parent ? Array.from(parent.children) : [document.body]) observer.observe(child)
    }
  })
  onBeforeUnmount(() => {
    window.removeEventListener('resize', update)
    observer?.disconnect()
  })
  watch(() => toValue(target), () => nextTick(update))

  return computed(() => `${height.value}px`)
}
