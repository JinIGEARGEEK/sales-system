// Where a Kanban board uses its phone layout: below md, plus a phone held
// sideways (wider than md, but touch and short).
export const PHONE_BOARD_QUERY = '(max-width: 767.98px), (pointer: coarse) and (max-height: 500px)'

/** Whether the phone board applies, kept current as the screen turns or resizes. */
export const usePhoneBoard = () => {
  const media = import.meta.client ? window.matchMedia?.(PHONE_BOARD_QUERY) : undefined
  const isPhoneBoard = ref(!!media?.matches)
  const update = () => { isPhoneBoard.value = !!media?.matches }
  onMounted(() => media?.addEventListener('change', update))
  onBeforeUnmount(() => media?.removeEventListener('change', update))
  return isPhoneBoard
}
