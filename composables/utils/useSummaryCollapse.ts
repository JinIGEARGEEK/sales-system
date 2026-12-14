import type { InjectionKey, Ref } from 'vue'

// A record's summary strip on a phone (below md) shows its first facts only:
// tiles marked `phone-secondary` (CrmSummaryItem) fold behind a "More" toggle
// that CrmRecordDetailLayout renders while any such tile exists. From md up
// every tile shows and the toggle is hidden.
export interface SummaryCollapse {
  expanded: Ref<boolean>
  secondaryCount: Ref<number>
}

export const SUMMARY_COLLAPSE_KEY: InjectionKey<SummaryCollapse> = Symbol('summaryCollapse')

// For the layout: the state its tiles register with.
export const provideSummaryCollapse = (): SummaryCollapse => {
  const state: SummaryCollapse = { expanded: ref(false), secondaryCount: ref(0) }
  provide(SUMMARY_COLLAPSE_KEY, state)
  return state
}

// For a tile: whether it's currently folded away on phones. Registers itself
// while mounted, so the toggle shows only when something is folded.
export const useSummaryTileCollapse = (secondary: () => boolean) => {
  const state = inject(SUMMARY_COLLAPSE_KEY, null)
  const registered = ref(false)
  const sync = () => {
    if (!state) return
    const want = secondary()
    if (want === registered.value) return
    state.secondaryCount.value += want ? 1 : -1
    registered.value = want
  }
  onMounted(() => {
    sync()
    watch(secondary, sync)
  })
  onBeforeUnmount(() => {
    if (state && registered.value) state.secondaryCount.value -= 1
  })
  return computed(() => Boolean(state) && secondary() && !state!.expanded.value)
}
