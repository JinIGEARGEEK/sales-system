import type { MaybeRefOrGetter } from 'vue'

export type ScrollCueSide = 'left' | 'right'

// Which edges of a horizontal scroller still have content beyond them (1px
// slack for sub-pixel widths). Pure, so it's unit-tested on its own.
export const scrollEdges = ({ scrollLeft, clientWidth, scrollWidth }: { scrollLeft: number, clientWidth: number, scrollWidth: number }) => ({
  left: scrollLeft > 1,
  right: scrollLeft + clientWidth < scrollWidth - 1,
})

/**
 * Edge cues for a sideways-scrolling Kanban board (Deals/Potential Customers
 * `PipelineBoard`, Overview Pipeline): `canScroll` says which sides still
 * have lanes off-screen (drives `<CrmKanbanScrollCues>`), `edgeStyle` goes on
 * the scroller's `:style` for the `scroll-edge-rounded` utility (the heights
 * of its horizontal scrollbar and bottom padding, which the rounded mask
 * treats separately), and `scrollBy` pages the board along.
 *
 * Call `update` from the scroller's `@scroll.passive`. It also runs when the
 * scroller or any of its direct children resize; call `refresh` after the
 * children themselves change (lanes added/removed, a zone collapsed) so the
 * new ones are observed. `onUpdate` runs after every update (the Overview
 * Pipeline tracks its active zone there).
 */
export const useScrollCues = (
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  { onUpdate }: { onUpdate?: () => void } = {},
) => {
  const canScroll = reactive({ left: false, right: false })
  const edgeBar = ref(0)
  const edgePad = ref(0)
  const edgeStyle = computed(() => ({ '--scroll-edge-bar': `${edgeBar.value}px`, '--scroll-edge-pad': `${edgePad.value}px` }))

  const update = () => {
    const el = toValue(target)
    if (!el) return
    Object.assign(canScroll, scrollEdges(el))
    // The scrollbar is 0 high with overlay scrollbars, or when nothing overflows.
    edgeBar.value = el.offsetHeight - el.clientHeight
    edgePad.value = Number.parseFloat(getComputedStyle(el).paddingBottom) || 0
    onUpdate?.()
  }

  const scrollBy = (side: ScrollCueSide) => {
    const el = toValue(target)
    if (!el) return
    el.scrollBy({ left: (side === 'left' ? -1 : 1) * Math.max(240, el.clientWidth * 0.8) })
  }

  let observer: ResizeObserver | undefined
  const observe = () => {
    observer?.disconnect()
    observer = undefined
    const el = toValue(target)
    if (!el || typeof ResizeObserver === 'undefined') return
    observer = new ResizeObserver(() => update())
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
  }
  const refresh = () => nextTick(() => {
    observe()
    update()
  })

  watch(() => toValue(target), refresh)
  onMounted(refresh)
  onBeforeUnmount(() => observer?.disconnect())

  return { canScroll, edgeStyle, update, refresh, scrollBy }
}
