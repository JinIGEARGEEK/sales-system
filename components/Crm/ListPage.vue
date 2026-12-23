<template>
  <!-- The skeleton every list page shares (biz_spec/design-system.md §5.4
  "List page scaffold"): title + description, the header actions (with the
  filter toggle when the page has a `#filters` slot), optional tabs, the
  hideable filter bar with its "filters still apply" hint, then the page's
  own content, bulk bar and dialogs. The page keeps only its data, columns,
  filters and handlers. -->
  <div class="p-5">
    <AccessGate :can-access="canAccess">
      <!-- Title and actions share a row (actions wrap under it on narrow
      screens); the description runs full width below, so a long one never
      pushes the actions off the title's line. -->
      <div
        class="flex flex-wrap items-center justify-between gap-2"
        :class="description ? 'mb-1' : 'mb-4'"
        data-cy="list-page-header"
      >
        <!-- `#header-leading` (the Kanban/List switch) sits right of the
        title, apart from the actions. -->
        <div class="flex min-w-0 items-center gap-3">
          <h2 class="text-xl font-medium">{{ title }}</h2>
          <slot name="header-leading" />
        </div>
        <CrmHeaderActions
          :actions="actions"
          :filters="hasFilters ? { open: filtersOpen, count: filterCount, controls: filterBarId } : null"
          @toggle-filters="toggleFilters"
        />
      </div>
      <p v-if="description" class="mb-4 max-w-4xl text-sm text-(--color-gray)" :data-cy="`${pageKey}-description`">{{ description }}</p>

      <slot name="tabs" />

      <template v-if="hasFilters">
        <!-- Collapsed by default on phones: the way in sits on the page, not
        only in the header's ⋮ menu. -->
        <CrmFilterToggle
          v-if="collapseFilters"
          class="mb-3 min-h-11 md:hidden"
          data-cy="filter-toggle-phone"
          :open="filtersOpen"
          :count="filterCount"
          :controls="filterBarId"
          @toggle="toggleFilters"
        />
        <CrmFiltersHiddenHint :open="filtersOpen" :count="filterCount" @show="toggleFilters" @clear="emit('clearFilters')" />
        <CrmFilterBar v-show="filtersOpen" :id="filterBarId" class="mb-4">
          <slot name="filters" />
        </CrmFilterBar>
      </template>

      <slot />
      <slot name="bulk-bar" />
      <slot name="modals" />
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  // Names this list: the filter bar's remembered visibility
  // (useFilterBarVisibility), its id `<pageKey>-filter-bar` and the
  // description's data-cy `<pageKey>-description`.
  pageKey: string
  title: string
  description?: string
  // Header buttons (CrmHeaderActions: inline from md, primary + ⋮ on phones).
  actions?: CrmHeaderAction[]
  // Active filters, search included (useListFilters' activeCount): the
  // toggle's badge and the hidden-filters hint.
  filterCount?: number
  // usePageAccess's verdict; false shows AccessGate's notice instead.
  canAccess?: boolean
  // Board pages: the filter bar starts hidden on phones, so the lanes get
  // the screen.
  phoneFiltersCollapsed?: boolean
}>(), {
  description: undefined,
  actions: () => [],
  filterCount: 0,
  canAccess: true,
})

const emit = defineEmits<{
  // The hidden-filters hint's Clear filters.
  clearFilters: []
}>()

const slots = useSlots()
const hasFilters = computed(() => !!slots.filters)
const filterBarId = computed(() => `${props.pageKey}-filter-bar`)

// Shown until the viewer hides it (the other way round for a board on a
// phone); remembered per page.
const collapseFilters = props.phoneFiltersCollapsed && usePhoneBoard().value
const { open: filtersOpen, toggle: toggleFilters } = useFilterBarVisibility(props.pageKey, { hiddenByDefault: collapseFilters })

defineExpose({ filtersOpen, toggleFilters })
</script>
