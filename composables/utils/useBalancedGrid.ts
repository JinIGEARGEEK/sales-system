import type { Ref } from 'vue'

// Columns for a grid of equal tiles so its rows come out even: as many per
// row as fit at `minTilePx`, then spread over the fewest rows (8 tiles where
// 6 fit → 4 + 4, not 6 + 2; 7 → 4 + 3). Counts only the children that are
// shown (a phone-folded tile or a hidden toggle doesn't count) and follows
// the grid's width and children. Below `fromPx` of viewport width it returns
// undefined, so the grid's own classes apply (a phone's fixed 2 columns).
export const balancedColumns = (count: number, width: number, minTilePx: number, gapPx: number): number => {
  if (count <= 0) return 1
  const fit = Math.max(1, Math.floor((width + gapPx) / (minTilePx + gapPx)))
  const rows = Math.ceil(count / fit)
  return Math.ceil(count / rows)
}

export const useBalancedGrid = (target: Ref<HTMLElement | null | undefined>, options: { minTilePx: number, gapPx: number, fromPx: number }) => {
  const columns = ref<number | undefined>()

  const measure = () => {
    const el = target.value
    if (!el || window.innerWidth < options.fromPx) {
      columns.value = undefined
      return
    }
    const style = getComputedStyle(el)
    const width = el.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight)
    const shown = [...el.children].filter(child => (child as HTMLElement).offsetParent !== null && !(child as HTMLElement).dataset.gridExtra).length
    columns.value = balancedColumns(shown, width, options.minTilePx, options.gapPx)
  }

  let resize: ResizeObserver | undefined
  let mutation: MutationObserver | undefined
  watch(target, (el) => {
    resize?.disconnect()
    mutation?.disconnect()
    if (!el) return
    resize = new ResizeObserver(() => measure())
    resize.observe(el)
    // A tile appearing/disappearing (v-if) or folding (class change).
    mutation = new MutationObserver(() => measure())
    mutation.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })
    measure()
  }, { immediate: true, flush: 'post' })
  onBeforeUnmount(() => {
    resize?.disconnect()
    mutation?.disconnect()
  })

  const gridStyle = computed(() => (columns.value ? { gridTemplateColumns: `repeat(${columns.value}, minmax(0, 1fr))` } : undefined))
  return { columns, gridStyle }
}
