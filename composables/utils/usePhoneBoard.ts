// Where a Kanban board uses its phone layout: below md, plus a phone held
// sideways (wider than md, but touch and short).
export const PHONE_BOARD_QUERY = '(max-width: 767.98px), (pointer: coarse) and (max-height: 500px)'
export const TOUCH_SCREEN_QUERY = '(pointer: coarse)'

/** Whether a media query matches, kept current as the screen turns or resizes. */
export const useMediaMatch = (query: string) => {
  const media = import.meta.client ? window.matchMedia?.(query) : undefined
  const matches = ref(!!media?.matches)
  const update = () => { matches.value = !!media?.matches }
  onMounted(() => media?.addEventListener('change', update))
  onBeforeUnmount(() => media?.removeEventListener('change', update))
  return matches
}

/** Whether the phone board applies. */
export const usePhoneBoard = () => useMediaMatch(PHONE_BOARD_QUERY)

/** Whether the main pointer is a finger (phones, tablets), not a mouse. */
export const useTouchScreen = () => useMediaMatch(TOUCH_SCREEN_QUERY)
