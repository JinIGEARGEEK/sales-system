import type { MaybeRefOrGetter } from 'vue'
import type Sortable from 'sortablejs'

export const PHONE_QUERY = '(max-width: 767px)'
// Hold this long before a card lifts, so a swipe still scrolls.
export const TOUCH_DRAG_DELAY = 300

export interface TouchCardDrop {
  key: string
  from: string
  to: string
  // Indexes among the lane's cards only; newIndex is where the card ended up.
  oldIndex: number
  newIndex: number
}

/**
 * Long-press drag for the phone Kanban board (native HTML5 drag doesn't work
 * well on touch): makes every `[data-drag-lane]` under `root` a SortableJS list
 * of `[data-drag-card]` elements. SortableJS moves DOM nodes itself, which Vue
 * doesn't know about, so each drop first puts the card back and then reports
 * it: the data change is what moves the card. SortableJS is loaded only on
 * phones. `watchSource` changing (lanes added, first load done) rebinds.
 */
export const useTouchCardDrag = (
  root: MaybeRefOrGetter<HTMLElement | null | undefined>,
  { watchSource, onDrop }: { watchSource: () => unknown, onDrop: (drop: TouchCardDrop) => void },
) => {
  const dragging = ref(false)
  // A long-press released in place can still fire a click: ignore it.
  let endedAt = 0
  const justDragged = () => Date.now() - endedAt < 350

  let instances: Sortable[] = []
  let run = 0
  let next: Node | null = null
  let media: MediaQueryList | undefined

  const destroy = () => {
    instances.forEach(instance => instance.destroy())
    instances = []
    dragging.value = false
  }

  const bind = async () => {
    const current = ++run
    destroy()
    if (!toValue(root) || !media?.matches) return
    const { default: SortableJs } = await import('sortablejs')
    const el = toValue(root)
    if (current !== run || !el) return
    for (const lane of el.querySelectorAll<HTMLElement>('[data-drag-lane]')) {
      const locked = lane.dataset.dragLocked === 'true'
      instances.push(SortableJs.create(lane, {
        group: { name: 'kanban', pull: !locked, put: !locked },
        sort: !locked,
        disabled: locked,
        draggable: '[data-drag-card]',
        filter: '[data-no-drag]',
        preventOnFilter: false,
        delay: TOUCH_DRAG_DELAY,
        delayOnTouchOnly: true,
        touchStartThreshold: 5,
        animation: 150,
        forceFallback: true,
        fallbackOnBody: true,
        fallbackTolerance: 3,
        forceAutoScrollFallback: true,
        bubbleScroll: true,
        scrollSensitivity: 60,
        scrollSpeed: 12,
        ghostClass: 'opacity-40',
        onStart: (event) => {
          next = event.item.nextSibling
          dragging.value = true
          navigator.vibrate?.(15)
        },
        onEnd: (event) => {
          dragging.value = false
          endedAt = Date.now()
          event.from.insertBefore(event.item, next?.parentNode === event.from ? next : null)
          onDrop({
            key: event.item.dataset.dragCard!,
            from: event.from.dataset.dragLane!,
            to: event.to.dataset.dragLane!,
            oldIndex: event.oldDraggableIndex!,
            newIndex: event.newDraggableIndex!,
          })
        },
      }))
    }
  }

  onMounted(() => {
    media = window.matchMedia?.(PHONE_QUERY)
    media?.addEventListener('change', bind)
    bind()
  })
  watch([() => toValue(root), watchSource], bind, { flush: 'post' })
  onBeforeUnmount(() => {
    run++
    media?.removeEventListener('change', bind)
    destroy()
  })

  return { dragging, justDragged }
}
