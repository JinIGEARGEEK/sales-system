// Who a campaign wizard run creates tasks for (pages/crm/campaigns/new.vue).
//
// Two modes, each keeping its own choices so switching back and forth loses
// nothing:
// - auto: everyone the filters match (`matched`), minus names clicked out.
//   Removals are kept by key, so they survive a refetch (typing a search).
// - manual: only the names clicked in. Starts empty, never a copy of the
//   auto match; picks are kept with their names, so people found by
//   different searches can go into one campaign. Capped at `maxTargets`
//   (the Admin-set run size limit).
//
// `reset()` empties both (the page calls it when the target kind changes,
// since a Company's picks mean nothing on the Leads list).

export const campaignTargetKey = (target: Pick<CampaignTarget, 'type' | 'id'>) => `${target.type}-${target.id}`

export const useCampaignAudience = (matched: Ref<CampaignTarget[]>, maxTargets: Ref<number> = ref(CAMPAIGN_MAX_TARGETS)) => {
  const mode = ref<CampaignAudienceMode>('auto')

  // Auto: left-out keys.
  const excludedKeys = ref(new Set<string>())
  const isExcluded = (target: CampaignTarget) => excludedKeys.value.has(campaignTargetKey(target))
  const excludedCount = computed(() => matched.value.filter(isExcluded).length)
  const toggleExcluded = (target: CampaignTarget) => {
    const next = new Set(excludedKeys.value)
    if (!next.delete(campaignTargetKey(target))) next.add(campaignTargetKey(target))
    excludedKeys.value = next
  }
  const addAllBack = () => { excludedKeys.value = new Set() }

  // Manual: picked targets by key, in the order they were picked.
  const picked = ref(new Map<string, CampaignTarget>())
  const isPicked = (target: CampaignTarget) => picked.value.has(campaignTargetKey(target))
  const pickedCount = computed(() => picked.value.size)
  const pickLimitReached = computed(() => picked.value.size >= maxTargets.value)
  const allShownPicked = computed(() => matched.value.every(isPicked))
  const togglePick = (target: CampaignTarget) => {
    const next = new Map(picked.value)
    if (!next.delete(campaignTargetKey(target))) {
      if (next.size >= maxTargets.value) return
      next.set(campaignTargetKey(target), target)
    }
    picked.value = next
  }
  const pickAllShown = () => {
    const next = new Map(picked.value)
    for (const target of matched.value) {
      if (next.size >= maxTargets.value) break
      next.set(campaignTargetKey(target), target)
    }
    picked.value = next
  }
  const clearPicked = () => { picked.value = new Map() }

  // Whichever mode is on: is this match in, and flip it.
  const isChosen = (target: CampaignTarget) => (mode.value === 'manual' ? isPicked(target) : !isExcluded(target))
  const toggle = (target: CampaignTarget) => (mode.value === 'manual' ? togglePick(target) : toggleExcluded(target))

  const selected = computed<CampaignTarget[]>(() => (mode.value === 'manual'
    ? [...picked.value.values()]
    : matched.value.filter(target => !isExcluded(target))))

  const reset = () => {
    excludedKeys.value = new Set()
    picked.value = new Map()
  }

  // For an unsaved-changes snapshot.
  const snapshot = () => [mode.value, [...excludedKeys.value], [...picked.value.keys()]]

  return {
    mode,
    selected,
    isChosen,
    toggle,
    excludedCount,
    addAllBack,
    pickedCount,
    pickLimitReached,
    allShownPicked,
    pickAllShown,
    clearPicked,
    reset,
    snapshot,
  }
}
