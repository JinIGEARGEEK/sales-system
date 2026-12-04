// Show the first `limit` items of a possibly long list, with a toggle for the
// rest. Rendering hundreds of chips/badges at once made the campaign wizard
// janky; most of the time the first few names are all anyone reads.
export const useShowMore = <T>(items: () => T[], limit: number) => {
  const expanded = ref(false)
  const visible = computed(() => (expanded.value ? items() : items().slice(0, limit)))
  const hiddenCount = computed(() => Math.max(0, items().length - limit))
  const toggle = () => { expanded.value = !expanded.value }
  return { visible, hiddenCount, expanded, toggle }
}
