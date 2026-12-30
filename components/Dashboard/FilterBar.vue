<template>
  <div class="mb-6">
    <!-- The compact list-page filter bar (design-system §5.4). One period
    control: a preset, or "Custom range…" which opens the date range picker
    next to it (a typed/picked range that matches no preset shows as custom
    too). Not sticky: a stuck offset kept landing on the layout header. -->
    <CrmFilterBar>
      <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <div class="w-full sm:w-44">
          <InputSelect
            :model-value="periodValue"
            :options="periodOptions"
            :aria-label="t('crm.dashboard.filterPeriod')"
            name="periodPreset"
            data-cy="dashboard-period"
            @update:model-value="onPeriod($event as string)"
          />
        </div>
        <div v-if="showRangePicker" class="w-full sm:w-56">
          <InputDateRangePicker
            :model-value="dateRange"
            :aria-label="t('crm.dashboard.filterDateRange')"
            :placeholder="t('crm.dashboard.dateRangePlaceholder')"
            name="dateRange"
            data-cy="dashboard-date-range"
            @update:model-value="emit('update:dateRange', $event)"
          />
        </div>
        <div class="w-full sm:w-52">
          <InputSelect
            :model-value="salesRepFilter"
            :options="salesRepOptions"
            :aria-label="t('crm.dashboard.filterSalesRep')"
            name="salesRepFilter"
            data-cy="dashboard-team-filter"
            @update:model-value="emit('update:salesRepFilter', $event as string)"
          />
        </div>
        <CrmMoreFilters :count="secondaryFilterCount">
          <div class="w-full sm:w-44">
            <InputSelect
              :model-value="businessUnitFilter"
              :options="businessUnitOptions"
              :aria-label="t('crm.dashboard.filterBusinessUnit')"
              name="businessUnitFilter"
              @update:model-value="emit('update:businessUnitFilter', $event as string)"
            />
          </div>
          <div class="w-full sm:w-40">
            <InputSelect
              :model-value="channelFilter"
              :options="channelOptions"
              :aria-label="t('crm.dashboard.filterChannel')"
              name="channelFilter"
              @update:model-value="emit('update:channelFilter', $event as string)"
            />
          </div>
          <div class="w-full sm:w-40">
            <InputSelect
              :model-value="companyTagFilter || ALL"
              :options="tagOptions"
              :aria-label="t('crm.dashboard.filterCompanyTag')"
              name="companyTagFilter"
              data-cy="dashboard-tag-filter"
              @update:model-value="emit('update:companyTagFilter', $event === ALL ? '' : $event as string)"
            />
          </div>
        </CrmMoreFilters>
        <UButton
          v-if="hasActiveFilters"
          icon="material-symbols:filter-alt-off-outline"
          :label="t('crm.dashboard.clearFilters')"
          variant="ghost"
          color="neutral"
          size="sm"
          class="self-start sm:self-auto"
          data-cy="dashboard-clear-filters"
          @click="onClear"
        />
        <span class="text-xs text-(--color-gray) sm:ml-auto">{{ t('crm.dashboard.showingDeals', { count: filteredCount, total: totalCount }) }}</span>
      </div>
    </CrmFilterBar>

    <UAlert
      v-if="filteredCount === 0 && hasActiveFilters"
      class="mt-3"
      :title="t('crm.dashboard.noDealsMatch')"
      :ui="{
        root: 'items-center gap-2 border-l-4 border-l-(--color-warning-hover) bg-(--color-warning-toast)/20 p-2 shadow-sm ring-0',
        title: 'text-sm font-medium text-(--color-black)',
      }"
    >
      <template #leading>
        <div class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-warning-hover)/25">
          <UIcon name="material-symbols:search-off-outline" class="size-3.5 text-(--color-warning-hover)" />
        </div>
      </template>
    </UAlert>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  dateRange: { start: string, end: string } | null
  activePreset: string | null
  periodPresets: Select[]
  businessUnitFilter: string
  businessUnitOptions: Select[]
  channelFilter: string
  channelOptions: Select[]
  salesRepFilter: string
  // Who the page starts on (a Sales Rep: themselves); not a filter to clear.
  defaultSalesRep: string
  salesRepOptions: Select[]
  // A company tag name; '' = every tag.
  companyTagFilter: string
  tagOptions: Select[]
  filteredCount: number
  totalCount: number
}>()

const emit = defineEmits<{
  'update:dateRange': [value: { start: string, end: string } | null]
  'apply-preset': [value: string]
  'update:businessUnitFilter': [value: string]
  'update:channelFilter': [value: string]
  'update:salesRepFilter': [value: string]
  'update:companyTagFilter': [value: string]
  'clear-filters': []
}>()

const ALL = 'all'
const CUSTOM = 'custom'

// "Custom range…" was picked but no range chosen yet: keep the picker open.
const customRequested = ref(false)
const isCustomRange = computed(() => Boolean(props.dateRange) && !props.activePreset)
const showRangePicker = computed(() => customRequested.value || isCustomRange.value)

const periodOptions = computed<Select[]>(() => [
  ...props.periodPresets,
  { label: t('crm.dashboard.periodCustomRange'), value: CUSTOM },
])
const periodValue = computed(() => (showRangePicker.value ? CUSTOM : (props.activePreset ?? ALL)))

const onPeriod = (value: string) => {
  if (value === CUSTOM) {
    customRequested.value = true
    return
  }
  customRequested.value = false
  emit('apply-preset', value)
}

const onClear = () => {
  customRequested.value = false
  emit('clear-filters')
}

// Hidden behind "More filters" on a phone; the badge keeps an active one visible.
const secondaryFilterCount = computed(() => [
  props.businessUnitFilter !== ALL,
  props.channelFilter !== ALL,
  Boolean(props.companyTagFilter),
].filter(Boolean).length)

const hasActiveFilters = computed(() => Boolean(props.dateRange)
  || props.salesRepFilter !== props.defaultSalesRep
  || secondaryFilterCount.value > 0)
</script>
