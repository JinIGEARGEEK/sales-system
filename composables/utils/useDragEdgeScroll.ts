import type { MaybeRefOrGetter } from 'vue'

export const DRAG_EDGE_ZONE = 80
export const DRAG_EDGE_MAX_SPEED = 20

// Horizontal scroll speed (px per frame) for a drag pointer at `x` over a
// scroller spanning [left, right]: 0 outside the edge zones, ramping up to
// `max` at the very edge (negative = scroll left). Pure, so it's unit-tested
// on its own.
export const dragEdgeSpeed = (
  x: number,
  { left, right }: { left: number, right: number },
  { zone = DRAG_EDGE_ZONE, max = DRAG_EDGE_MAX_SPEED }: { zone?: number, max?: number } = {},
) => {
  if (x < left || x > right) return 0
  if (x < left + zone) return -Math.ceil(max * (1 - (x - left) / zone))
  if (x > right - zone) return Math.ceil(max * (1 - (right - x) / zone))
  return 0
}

/**
 * Auto-scrolls a sideways Kanban board while a card is dragged near its
 * left/right edge, so a lane that's off-screen can be reached in one drag
 * (native HTML5 drag barely scrolls an overflow container on its own).
 * `active` is true while a drag is in progress; feed every `dragover` over
 * the board (and its edge cues) to `onDragOver`.
 */
export const useDragEdgeScroll = (
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
  active: MaybeRefOrGetter<boolean>,
) => {
  let pointerX: number | null = null
  let frame = 0

  const tick = () => {
    frame = 0
    const el = toValue(target)
    if (!el || pointerX === null || !toValue(active)) return
    const speed = dragEdgeSpeed(pointerX, el.getBoundingClientRect())
    // `instant`: the board has scroll-smooth for its arrow buttons, which
    // would otherwise turn every per-frame step into its own animation.
    if (speed) el.scrollBy({ left: speed, behavior: 'instant' })
    frame = requestAnimationFrame(tick)
  }

  const stop = () => {
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    pointerX = null
  }

  const onDragOver = (event: DragEvent) => {
    if (!toValue(active)) return
    pointerX = event.clientX
    if (!frame) frame = requestAnimationFrame(tick)
  }

  watch(() => toValue(active), (isActive) => {
    if (!isActive) stop()
  })
  onBeforeUnmount(stop)

  return { onDragOver }
}
