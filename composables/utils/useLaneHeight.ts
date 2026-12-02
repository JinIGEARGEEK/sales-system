import type { MaybeRefOrGetter } from 'vue'

export const LANE_HEIGHT_MIN = 360
export const LANE_HEIGHT_MAX = 575

// The lane height for a given lane top (in page coordinates) — the room left
// down to the viewport's bottom edge minus `bottomGap`, clamped to
// [min, max]. Pure, so it's unit-tested on its own.
export const fitLaneHeight = (
  laneTop: number,
  viewportHeight: number,
  { min = LANE_HEIGHT_MIN, max = LANE_HEIGHT_MAX, bottomGap = 28 }: { min?: number, max?: number, bottomGap?: number } = {},
) => Math.min(max, Math.max(min, Math.floor(viewportHeight - laneTop - bottomGap)))

/**
 * Height for Kanban lanes (Deals/Potential Customers boards, Overview
 * Pipeline) so the whole board fits on screen: the space from the lanes' top
 * edge (measured as if the page were scrolled to the top) down to the bottom
 * of the viewport, minus `bottomGap` (whatever padding sits below the lanes),
 * clamped to [min, max] (360–575px). On a short screen it stops at `min` and
 * the page scrolls; on a tall one it stops at `max`.
 *
 * `target` must be reactive (a template ref, or a getter over one) — a board
 * whose lanes render after mount (the Overview Pipeline waits for its data)
 * is measured as soon as the element appears. The page's scroll container
 * is observed from then on, so content above the board changing height (a
 * banner, filters wrapping) re-measures too, as does a window resize.
 *
 * Returns a CSS length for a `--lane-h` custom property, so a lane can opt in
 * from md up only (`md:h-(--lane-h)`) and stay auto-height on phones.
 */
export const useLaneHeight = (
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  options: { min?: number, max?: number, bottomGap?: number } = {},
) => {
  const height = ref(options.max ?? LANE_HEIGHT_MAX)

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
    height.value = fitLaneHeight(top, window.innerHeight, options)
  }

  // (Re)observes the scroll container's children once the target exists —
  // not at mount, when a data-driven board may not have rendered yet.
  let observer: ResizeObserver | undefined
  const observe = (el: HTMLElement | null | undefined) => {
    observer?.disconnect()
    observer = undefined
    if (!el || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(() => update())
    const parent = scrollParent(el)
    for (const child of parent ? Array.from(parent.children) : [document.documentElement]) observer.observe(child)
  }

  onMounted(() => window.addEventListener('resize', update))
  onBeforeUnmount(() => {
    window.removeEventListener('resize', update)
    observer?.disconnect()
  })
  watch(() => toValue(target), (el) => {
    observe(el)
    nextTick(update)
  }, { immediate: true, flush: 'post' })

  return computed(() => `${height.value}px`)
}
