<template>
  <div class="p-5">
    <AccessGate :can-access="canAccess">
      <div class="overview-screen flex flex-col gap-3">
        <!-- One compact header row so the board gets the screen: title (the
        page's explainer is a tooltip), period, a Filters button that opens
        search + filters in a popover, then refresh and PDF. -->
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-xl font-medium">{{ t('crm.overviewPipeline.heading') }}</h2>
          <UTooltip :text="t('crm.overviewPipeline.subheading')" :content="{ side: 'bottom' }">
            <UButton
              icon="material-symbols:info-outline"
              color="neutral"
              variant="ghost"
              size="xs"
              class="rounded-full"
              :aria-label="t('crm.overviewPipeline.subheading')"
            />
          </UTooltip>

          <CrmStatusPill v-model="period" :options="periodOptions" class="flex-wrap [&>button]:whitespace-nowrap" data-cy="overview-period" />
          <UTooltip :text="t('crm.overviewPipeline.periodContext', { range: periodRangeLabel, days: periodDays })">
            <span class="hidden items-center gap-1 text-xs text-(--color-dark-gray) 2xl:flex" data-cy="overview-period-range">
              <UIcon name="material-symbols:calendar-month-outline" class="size-4 text-(--color-gray)" />
              {{ periodRangeLabel }}
            </span>
          </UTooltip>

          <UPopover v-model:open="filtersOpen" :content="{ align: 'start' }">
            <UButton
              color="neutral"
              :variant="activeFilterCount ? 'soft' : 'outline'"
              icon="material-symbols:filter-list"
              class="nav-glow"
              :class="{ 'is-active': activeFilterCount || filtersOpen }"
              :label="t('crm.overviewPipeline.filters.button')"
              :aria-expanded="filtersOpen"
              data-cy="overview-filters-toggle"
            >
              <template v-if="activeFilterCount" #trailing>
                <UBadge size="sm" color="primary" variant="solid" :label="String(activeFilterCount)" data-cy="overview-filters-count" />
              </template>
            </UButton>
            <template #content>
              <div class="flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 p-3" data-cy="overview-filters">
                <InputText v-model="search" :placeholder="t('crm.overviewPipeline.filters.search')" :aria-label="t('crm.overviewPipeline.filters.search')" name="overviewSearch" />
                <InputSelect v-model="assigneeFilter" :options="teamMemberFilterOptions" :aria-label="t('crm.overviewPipeline.filters.assignee')" name="overviewAssignee" />
                <InputSelect v-model="sourceFilter" :options="sourceOptions" :aria-label="t('crm.overviewPipeline.filters.source')" name="overviewSource" />
                <InputSelect v-model="businessUnitFilter" :options="businessUnitFilterOptions" :aria-label="t('crm.overviewPipeline.filters.businessUnit')" name="overviewBusinessUnit" />
                <InputSelect v-model="tagFilter" :options="tagOptions" :aria-label="t('crm.overviewPipeline.filters.tag')" name="overviewTag" />
                <UButton
                  v-if="hasFilters"
                  color="neutral"
                  variant="link"
                  class="self-start px-0"
                  icon="material-symbols:filter-alt-off-outline"
                  :label="t('crm.overviewPipeline.filters.clear')"
                  @click="clearFilters"
                />
              </div>
            </template>
          </UPopover>

          <!-- Board ↔ compact (all three zones on one screen, counts + one
          line per record); remembered per browser like collapsed zones. -->
          <UButton
            color="neutral"
            :variant="compact ? 'soft' : 'outline'"
            :icon="compact ? 'material-symbols:view-kanban-outline' : 'material-symbols:view-agenda-outline'"
            :label="compact ? t('crm.overviewPipeline.boardView') : t('crm.overviewPipeline.compactView')"
            :aria-pressed="compact"
            class="nav-glow"
            :class="{ 'is-active': compact }"
            data-cy="overview-view-toggle"
            @click="toggleCompact"
          />

          <span class="flex-1" />
          <span v-if="fetchedAtLabel" class="text-xs text-(--color-gray)">{{ fetchedAtLabel }}</span>
          <UTooltip :text="t('crm.overviewPipeline.refresh')">
            <UButton
              color="neutral"
              variant="outline"
              icon="material-symbols:refresh"
              :loading="loading"
              :aria-label="t('crm.overviewPipeline.refresh')"
              @click="refresh"
            />
          </UTooltip>
          <UTooltip :text="t('crm.overviewPipeline.exportPdfHint')">
            <ButtonPrimary
              outline
              icon="material-symbols:picture-as-pdf-outline"
              :label="t('crm.overviewPipeline.exportPdf')"
              :disabled="!overview"
              @click="onExportPdf"
            />
          </UTooltip>
        </div>

        <template v-if="overview">
          <div class="flex flex-col gap-4 transition-opacity" :class="loading ? 'opacity-60' : ''" :aria-busy="loading">
            <div v-if="isEmpty" class="flex flex-col items-center gap-2 rounded-xl border border-dashed border-(--color-card-border) bg-white px-6 py-12 text-center">
              <UIcon name="material-symbols:filter-list-off" class="size-8 text-(--color-gray)" />
              <p class="font-medium">{{ t('crm.overviewPipeline.empty.title') }}</p>
              <p class="text-sm text-(--color-gray)">{{ t('crm.overviewPipeline.empty.body') }}</p>
              <ButtonPrimary v-if="hasFilters" outline class="mt-2" :label="t('crm.overviewPipeline.filters.clear')" @click="clearFilters" />
            </div>
            <template v-else>
              <CrmOverviewPipelineCompactBoard
                v-if="compact"
                :zones="overview.zones"
                :selected-key="selectedKey"
                @select="onSelect"
              />
              <CrmOverviewPipelineBoard
                v-else
                :zones="overview.zones"
                :period="periodRange"
                :collapsed="collapsed"
                :selected-key="selectedKey"
                @select="onSelect"
                @toggle-collapse="toggleCollapse"
              />
            </template>
          </div>
        </template>
        <div v-else class="flex flex-col gap-4">
          <div class="flex gap-3 overflow-hidden">
            <USkeleton v-for="n in 5" :key="n" class="h-[clamp(360px,calc(100dvh-14rem),575px)] w-56 shrink-0 rounded-lg" />
          </div>
        </div>
      </div>

      <!-- Teleported to <body> so no scroll container in the layout can
      clip it when printing. -->
      <Teleport to="body">
        <CrmOverviewPipelinePrintReport
          v-if="overview"
          :data="overview"
          :period-label="`${periodOptions.find(o => o.value === period)?.label ?? ''} (${periodRangeLabel})`"
          :filters-label="filtersLabel"
        />
      </Teleport>

      <CrmOverviewPipelineCardPanel
        v-model:open="panelOpen"
        :selection="selection"
        :zone-lanes="selectionZoneLanes"
        @changed="refresh"
      />
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'
import {
  OVERVIEW_PERIOD_PRESETS,
  overviewPeriodLength,
  overviewPeriodRange,
  type OverviewPeriodPreset,
} from '~/composables/utils/usePipelineOverview'

const { t } = useI18n()
useHead({ title: t('crm.overviewPipeline.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...SALES_PIPELINE_ROLES)
const { dateFormat } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const overviewStore = usePipelineOverviewStore()
const teamMembersStore = useTeamMembersStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()
const businessUnitFilterOptions = useBusinessUnitFilterOptions()
const prospectSourcesStore = useProspectSourcesStore()
const leadSourcesStore = useLeadSourcesStore()
const tagsStore = useTagsStore()
const pipelineStagesStore = usePipelineStagesStore()
const prospectStagesStore = useProspectStagesStore()
const leadStagesStore = useLeadStagesStore()

// Filters live in the URL so a review view (e.g. "last week, Mint's deals")
// can be shared as a link or reopened with the back button.
const period = useQuerySyncedRef('period', 'week')
const assigneeFilter = useQuerySyncedRef('assigned_to', 'all')
const sourceFilter = useQuerySyncedRef('source', 'all')
const businessUnitFilter = useQuerySyncedRef('business_unit', 'all')
const tagFilter = useQuerySyncedRef('tag', 'all')
const search = useQuerySyncedRef('search', '', 400)

const periodPreset = computed<OverviewPeriodPreset>(() =>
  (OVERVIEW_PERIOD_PRESETS as string[]).includes(period.value) ? period.value as OverviewPeriodPreset : 'week')
const periodOptions = computed(() => OVERVIEW_PERIOD_PRESETS.map(p => ({ label: t(`crm.overviewPipeline.periods.${p}`), value: p })))
const periodRange = computed(() => overviewPeriodRange(periodPreset.value))
const periodDays = computed(() => overviewPeriodLength(periodRange.value))
const periodRangeLabel = computed(() => t('crm.overviewPipeline.periodRange', {
  from: dateFormat(periodRange.value.date_from),
  to: dateFormat(periodRange.value.date_to),
}))

// Prospect and Lead/Deal sources are separate admin lists; the filter offers
// both, and the backend matches each record against its own source field.
const sourceOptions = computed<Select[]>(() => {
  const seen = new Set<string>()
  const merged: Select[] = []
  for (const option of [...prospectSourcesStore.activeOptions, ...leadSourcesStore.activeOptions]) {
    const key = String(option.value)
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(option)
  }
  return [{ label: t('crm.overviewPipeline.filters.allSources'), value: 'all' }, ...merged]
})
const tagOptions = computed<Select[]>(() => [
  { label: t('crm.overviewPipeline.filters.allTags'), value: 'all' },
  ...tagsStore.items.filter(tag => tag.status === 'active').map(tag => ({ label: tag.name, value: tag.name })),
])

const filtersOpen = ref(false)
// How many of the popover's filters are set (shown on the Filters button).
const activeFilterCount = computed(() => [assigneeFilter, sourceFilter, businessUnitFilter, tagFilter].filter(f => f.value !== 'all').length + (search.value ? 1 : 0))
const hasFilters = computed(() => [assigneeFilter, sourceFilter, businessUnitFilter, tagFilter].some(f => f.value !== 'all') || search.value !== '')
const clearFilters = () => {
  assigneeFilter.value = 'all'
  sourceFilter.value = 'all'
  businessUnitFilter.value = 'all'
  tagFilter.value = 'all'
  search.value = ''
}
const filtersLabel = computed(() => {
  const parts: string[] = []
  if (assigneeFilter.value !== 'all') parts.push(String(teamMemberFilterOptions.value.find(o => o.value === assigneeFilter.value)?.label ?? assigneeFilter.value))
  for (const f of [sourceFilter, businessUnitFilter, tagFilter]) if (f.value !== 'all') parts.push(f.value)
  if (search.value) parts.push(`"${search.value}"`)
  return parts.join(', ')
})

const buildParams = (): PipelineOverviewParams => {
  const opt = (v: string) => (v === 'all' || v === '' ? undefined : v)
  return {
    ...periodRange.value,
    assigned_to: opt(assigneeFilter.value),
    source: opt(sourceFilter.value),
    business_unit: opt(businessUnitFilter.value),
    tag: opt(tagFilter.value),
    search: opt(search.value.trim()),
  }
}

const overview = computed(() => overviewStore.data)
const loading = computed(() => overviewStore.loading)
const fetchedAtLabel = computed(() => {
  const at = overviewStore.fetchedAt
  if (!at) return ''
  return t('crm.overviewPipeline.updatedAt', { time: `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}` })
})
const isEmpty = computed(() => !!overview.value && overview.value.zones.every(z => z.lanes.every(l => l.count === 0)))

const refresh = async () => {
  try {
    await overviewStore.fetch(buildParams())
  } catch (err) {
    notifyApiError(err)
  }
}

guardMounted(() => {
  refresh()
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  if (prospectSourcesStore.items.length === 0) prospectSourcesStore.fetchAll().catch(notifyApiError)
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (tagsStore.items.length === 0) tagsStore.fetchAll().catch(notifyApiError)
  // Lane colors/descriptions come from the stage configs, same as the
  // Kanban boards (usePipelineStageColors), so custom stages match there.
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyApiError)
  if (prospectStagesStore.items.length === 0) prospectStagesStore.fetchAll().catch(notifyApiError)
  leadStagesStore.ensureLoaded()
})
watch([periodPreset, assigneeFilter, sourceFilter, businessUnitFilter, tagFilter], () => { if (canAccess.value) refresh() })
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => { if (canAccess.value) refresh() }, 400)
})
onBeforeUnmount(() => clearTimeout(searchTimer))

// Collapsed zones are a per-viewer layout preference, so they're remembered
// in this browser only, not in the shareable URL.
const COLLAPSED_KEY = 'overview-pipeline:collapsed'
const collapsed = ref<Partial<Record<PipelineOverviewZoneKey, boolean>>>({})
onMounted(() => {
  try {
    collapsed.value = JSON.parse(localStorage.getItem(COLLAPSED_KEY) || '{}')
  } catch {
    collapsed.value = {}
  }
})
const COMPACT_KEY = 'overview-pipeline:compact'
const compact = ref(false)
onMounted(() => {
  try {
    compact.value = localStorage.getItem(COMPACT_KEY) === '1'
  } catch {
    compact.value = false
  }
})
const toggleCompact = () => {
  compact.value = !compact.value
  try {
    localStorage.setItem(COMPACT_KEY, compact.value ? '1' : '0')
  } catch {
    // Storage blocked; the switch still works for this visit.
  }
}

const toggleCollapse = (zone: PipelineOverviewZoneKey) => {
  collapsed.value = { ...collapsed.value, [zone]: !collapsed.value[zone] }
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(collapsed.value))
  } catch {
    // Storage blocked (private mode etc.); the toggle still works for this visit.
  }
}

// The open panel follows its record across refetches: after a stage move the
// card sits in a different lane object, so the selection is re-resolved from
// fresh data by zone + id. If the record is no longer on the board (e.g. moved
// into a terminal lane outside the period), the panel keeps the last snapshot
// rather than blanking.
const panelOpen = ref(false)
const selection = ref<PipelineOverviewSelection | null>(null)
const selectedKey = computed(() => (panelOpen.value && selection.value ? `${selection.value.zone}:${selection.value.card.id}` : null))
const selectionZoneLanes = computed(() => overview.value?.zones.find(z => z.key === selection.value?.zone)?.lanes ?? [])
watch(overview, (data) => {
  const current = selection.value
  if (!data || !current) return
  for (const lane of data.zones.find(z => z.key === current.zone)?.lanes ?? []) {
    const card = lane.cards.find(c => c.id === current.card.id)
    if (card) {
      selection.value = { zone: current.zone, lane, card }
      return
    }
  }
})
const onSelect = (payload: PipelineOverviewSelection) => {
  selection.value = payload
  panelOpen.value = true
}

const onExportPdf = () => window.print()
</script>

<style>
/* "Export PDF" prints only the PrintReport summary; the app chrome and the
   interactive board are hidden. Unscoped on purpose: it has to reach the
   layout's sidebar/header, which live outside this page's component. */
@media print {
  @page { size: A4 landscape; margin: 12mm; }
  body * { visibility: hidden; }
  .overview-print, .overview-print * { visibility: visible; }
  .overview-print { display: block !important; position: absolute; inset: 0 auto auto 0; width: 100%; }
}
</style>
