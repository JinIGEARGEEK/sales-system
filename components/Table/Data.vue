<template>
  <div
    tabindex="-1"
    class="rounded-lg border border-(--color-light-gray-2) bg-white p-3 outline-none"
    @keydown="onTableKeydown"
  >
    <!-- Mobile View -->
    <div class="md:hidden">
      <div v-if="!prop.loading">
        <div v-if="isShowSelect">
          <div class="pb-2">
            <UCheckbox
              v-model="isSelectAll"
              :label="t('global.table.selectAll')"
              @update:model-value="onSelectAll"
            />
          </div>
          <USeparator class="mb-2" />
        </div>
        <!-- Compact row per record (mobileRowLayout, from each column's
        `mobile` or its type/order): the title with the row's ⋮ menu, a
        "·"-joined subtitle line, a line of chips (status, score, inline
        selects) and a small muted "Label value" line. A title with a link
        (LINK type or the column's `to`) stretches over the row, so tapping
        anywhere opens the record; the checkbox, chips and menu sit above it. -->
        <div
          v-for="(row, rowIndex) in paginatedRows"
          :key="`row-${rowIndex}`"
          class="relative flex items-start gap-2 border-b last:border-none border-(--color-light-gray-2) first:pt-0 py-2.5 last:pb-0"
          data-cy="table-mobile-row"
        >
          <UCheckbox
            v-if="hasSelectColumn"
            :model-value="selected.includes(row)"
            :aria-label="t('global.table.selectRow', { n: rowIndex + 1 })"
            class="relative z-[1] pt-0.5"
            @update:model-value="toggleRowSelection(row)"
          />
          <div class="min-w-0 flex-1">
            <div v-if="mobileLayout.title" class="min-w-0 break-words text-sm font-medium text-(--color-black)" data-cy="table-mobile-title">
              <slot :name="`cell-${mobileLayout.title.field}`" :row="row" :is-mobile="true">
                <NuxtLink
                  v-if="mobileLayout.title.type === TABLE_CARD_TYPE.LINK && hasMobileCellValue(row[mobileLayout.title.field])"
                  :to="(row[mobileLayout.title.field] as TableTypeLink).path"
                  class="text-primary"
                  :class="{ 'row-stretched-link': !hasSelectColumn }"
                >
                  {{ (row[mobileLayout.title.field] as TableTypeLink).label }}
                </NuxtLink>
                <NuxtLink
                  v-else-if="mobileLayout.title.to && !mobileLayout.title.type && mobileLayout.title.to(row)"
                  :to="mobileLayout.title.to(row)"
                  class="focus-visible:outline-2 focus-visible:outline-(--color-focus)"
                  :class="{ 'row-stretched-link': !hasSelectColumn }"
                >
                  {{ row[mobileLayout.title.field] }}
                </NuxtLink>
                <TableCardType v-else is-mobile :type="mobileLayout.title.type" :item="row[mobileLayout.title.field]" />
              </slot>
            </div>
            <p
              v-if="mobileSubtitleColumns(row).length > 0"
              class="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs text-(--color-dark-gray)"
              data-cy="table-mobile-subtitle"
            >
              <template v-for="(column, i) in mobileSubtitleColumns(row)" :key="column.field">
                <span v-if="i > 0" aria-hidden="true">·</span>
                <span class="min-w-0 break-words">
                  <slot :name="`cell-${column.field}`" :row="row" :is-mobile="true">
                    <template v-if="!column.type">{{ row[column.field] }}</template>
                    <TableCardType v-else class="inline-block" is-mobile :type="column.type" :item="row[column.field]" />
                  </slot>
                </span>
              </template>
            </p>
            <div
              v-if="mobileChipColumns(row).length > 0"
              class="relative z-[1] mt-1.5 flex w-fit max-w-full flex-wrap items-center gap-1.5"
              data-cy="table-mobile-chips"
            >
              <div v-for="column in mobileChipColumns(row)" :key="column.field" class="min-w-0">
                <slot :name="`cell-${column.field}`" :row="row" :is-mobile="true">
                  <TableCardType is-mobile :type="column.type" :item="row[column.field]" />
                </slot>
              </div>
            </div>
            <dl
              v-if="mobileMetaColumns(row).length > 0"
              class="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-(--color-gray)"
              data-cy="table-mobile-meta"
            >
              <div v-for="column in mobileMetaColumns(row)" :key="column.field" class="flex min-w-0 items-baseline gap-1">
                <dt>{{ column.label }}</dt>
                <dd class="min-w-0 break-words text-(--color-dark-gray)">
                  <slot :name="`cell-${column.field}`" :row="row" :is-mobile="true">
                    <template v-if="!column.type">{{ row[column.field] }}</template>
                    <TableCardType v-else is-mobile :type="column.type" :item="row[column.field]" />
                  </slot>
                </dd>
              </div>
            </dl>
          </div>
          <UDropdownMenu
            v-if="actionColumn"
            :items="getActionMenuItems(actionColumn, row, rowIndex)"
          >
            <UButton
              data-cy="action-btn-mobile"
              icon="material-symbols:more-vert"
              variant="ghost"
              color="neutral"
              size="xs"
              class="relative z-[1] -mt-0.5"
              :aria-label="t('global.table.actions')"
            />
          </UDropdownMenu>
        </div>
        <div v-if="paginatedRows.length === 0">
          <slot name="empty">
            <!-- Both layouts are always in the DOM (CSS toggles which shows),
            so the mobile copy gets suffixed data-cy hooks (like
            action-btn-mobile/-desktop) to keep "table-empty" unique. -->
            <TableEmpty
              v-bind="emptyStateProps"
              data-cy-suffix="-mobile"
              @action="emit('emptyAction')"
              @clear-filters="emit('clearFilters')"
            />
          </slot>
        </div>
      </div>
      <div v-else class="flex flex-col gap-2">
        <USkeleton v-for="i in SKELETON_ROWS" :key="`mobile-skeleton-${i}`" class="h-14 w-full rounded-lg" />
      </div>
    </div>

    <!-- Desktop View -->
    <div class="hidden md:block">
      <div class="overflow-x-auto">
        <table class="w-full">
          <thead>
            <tr class="h-9 bg-(--color-light-gray-1)">
              <th
                v-for="col in prop.columns"
                :key="col.field"
                :class="[
                  'text-(--color-black) px-2 text-sm font-medium first:rounded-l-lg last:rounded-r-lg',
                  col.type === TABLE_CARD_TYPE.ACTION ? 'text-center' : 'text-left',
                  fitClass(col),
                ]"
                :style="columnStyle(col)"
                :aria-sort="col.isSort ? ariaSort(col.field) : undefined"
              >
                <div v-if="col.type === TABLE_CARD_TYPE.SELECTED">
                  <UCheckbox
                    v-model="isSelectAll"
                    :aria-label="t('global.table.selectAllRows')"
                    @update:model-value="onSelectAll"
                  />
                </div>
                <div v-else class="flex items-center gap-1">
                  <button
                    v-if="col.isSort"
                    type="button"
                    class="flex cursor-pointer items-center gap-1 rounded focus-visible:outline-2 focus-visible:outline-(--color-primary)"
                    :data-cy="`sort-${col.field}`"
                    @click="onSort(col.field)"
                  >
                    <span>{{ col.label }}</span>
                    <UIcon :name="sortIcon(col.field)" class="inline size-4" aria-hidden="true" />
                  </button>
                  <span v-else>{{ col.label }}</span>
                  <!-- Nuxt UI's Tooltip defaults to a fixed-height, single-line
                  (`truncate`/`nowrap`) content box, sized for short labels:
                  a longer explanation (e.g. classificationTooltip's MQL/SQL
                  definitions) has nothing to wrap it, so it lays out as one
                  very long line and runs off narrow/mobile viewports instead
                  of wrapping responsively. Override to a capped width that
                  wraps normally, safe for short tooltips too. -->
                  <UTooltip
                    v-if="col.tooltip"
                    :text="col.tooltip"
                    :ui="{ content: 'h-auto max-w-[min(20rem,80vw)] px-2.5 py-1.5', text: 'whitespace-normal' }"
                  >
                    <!-- A real button so keyboard users can reach it (the
                    tooltip opens on focus too) and it has a name. -->
                    <button
                      type="button"
                      class="inline-flex rounded-full align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
                      :aria-label="t('global.infoAbout', { name: col.label })"
                    >
                      <UIcon name="material-symbols:info-outline" class="size-4 text-(--color-gray)" aria-hidden="true" />
                    </button>
                  </UTooltip>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-if="!prop.loading">
              <tr
                v-for="(row, rowIndex) in paginatedRows"
                :key="`row-${rowIndex}`"
                class="hover:bg-(--color-primary-bg) border-t border-(--color-light-gray-2)"
              >
                <td
                  v-for="col in prop.columns"
                  :key="col.field"
                  :class="[
                    'px-2 py-2 text-sm text-(--color-black) align-top',
                    { 'text-center': col.type === TABLE_CARD_TYPE.ACTION },
                    fitClass(col),
                  ]"
                  :style="columnStyle(col)"
                >
                  <div v-if="col.type === TABLE_CARD_TYPE.ACTION" class="flex justify-center">
                    <UDropdownMenu
                      :items="getActionMenuItems(col, row, rowIndex)"
                    >
                      <UButton
                        data-cy="action-btn-desktop"
                        icon="material-symbols:more-vert"
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        :aria-label="t('global.table.actions')"
                      />
                    </UDropdownMenu>
                  </div>
                  <div v-else-if="col.type === TABLE_CARD_TYPE.SELECTED">
                    <UCheckbox
                      :model-value="selected.includes(row)"
                      :aria-label="t('global.table.selectRow', { n: rowIndex + 1 })"
                      @update:model-value="toggleRowSelection(row)"
                    />
                  </div>
                  <div v-else>
                    <slot :name="`cell-${col.field}`" :row="row" :is-mobile="false">
                      <!-- A column with `to` (the record's name): a real link,
                      so it can be focused, middle/cmd-clicked into a new tab
                      and reads as clickable (primary + underline on hover). -->
                      <NuxtLink
                        v-if="col.to && !col.type && col.to(row)"
                        :to="col.to(row)"
                        class="rounded-sm underline-offset-2 hover:text-(--color-primary) hover:underline focus-visible:outline-2 focus-visible:outline-(--color-focus)"
                        data-cy="table-cell-link"
                      >
                        {{ row[col.field] }}
                      </NuxtLink>
                      <!-- `emptyText` (e.g. "Unassigned"): shown, muted, for an
                      empty plain cell on desktop; the phone row just drops it. -->
                      <span v-else-if="col.emptyText && !col.type && !hasMobileCellValue(row[col.field])" class="text-(--color-gray)">{{ col.emptyText }}</span>
                      <TableCardType v-else :type="col.type" :item="row[col.field]" />
                    </slot>
                  </div>
                </td>
              </tr>
            </template>
            <template v-if="prop.loading">
              <tr v-for="i in SKELETON_ROWS" :key="`desktop-skeleton-${i}`">
                <td v-for="col in prop.columns" :key="col.field" class="px-2 py-2" :style="columnStyle(col)">
                  <USkeleton class="h-5 w-full" />
                </td>
              </tr>
            </template>
            <tr v-else-if="paginatedRows.length === 0">
              <td :colspan="prop.columns.length">
                <slot name="empty">
                  <TableEmpty v-bind="emptyStateProps" @action="emit('emptyAction')" @clear-filters="emit('clearFilters')" />
                </slot>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="prop.page > 0 && prop.rows.length > 0">
      <TablePagination
        :page="prop.page"
        :total="prop.total"
        :total-page="prop.totalPage"
        :per-page="prop.perPage"
        @change-page="onChangePage"
        @change-per-page="onChangePerPage"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { RouteLocationRaw } from 'vue-router'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { hasMobileCellValue, mobileRowLayout } from '~/composables/utils/useTableMobileLayout'

const prop = defineProps({
  columns: {
    type: Array as PropType<TableDataColumn[]>,
    default: () => [],
  },
  rows: {
    type: Array as PropType<TableRowData[]>,
    default: () => [],
  },
  loading: {
    type: Boolean,
    default: false,
  },
  page: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  totalPage: {
    type: Number,
    default: 0,
  },
  perPage: {
    type: Number,
    default: 10,
  },
  selectValue: {
    type: Array,
    default: () => [],
  },
  isShowSelect: {
    type: Boolean,
    default: false,
  },
  tableVerticalAlign: {
    type: String,
    default: 'top',
  },
  // When true, `rows` is assumed to already be just the current page (fetched
  // server-side) and is rendered as-is; `page`/`perPage` are only used to
  // drive TablePagination's controls/labels. When false (default), `rows` is
  // the full dataset and this component does the page slicing itself, as
  // every existing client-side-paginated caller expects.
  serverPaginated: {
    type: Boolean,
    default: false,
  },
  // ── Empty state (shown on both the desktop table and mobile cards when
  // there are no rows; a `#empty` slot replaces it entirely) ──
  // Heading; defaults to the generic "No data".
  emptyTitle: {
    type: String,
    default: undefined,
  },
  // Optional secondary line under the heading.
  emptyDescription: {
    type: String,
    default: undefined,
  },
  // Material Symbols icon name, e.g. 'material-symbols:person-add-outline'.
  emptyIcon: {
    type: String,
    default: undefined,
  },
  // Label of a call-to-action button (e.g. "Add Lead"). With `emptyActionTo`
  // it's a link; without, clicking emits `empty-action`.
  emptyActionLabel: {
    type: String,
    default: undefined,
  },
  emptyActionTo: {
    type: [String, Object] as PropType<RouteLocationRaw>,
    default: undefined,
  },
  // True while a search/filter is active: shows "No results match your
  // filters" with a Clear filters button (emits `clear-filters`) instead of
  // the title/description/CTA above.
  filtered: {
    type: Boolean,
    default: false,
  },
  // Controlled sort (added 2026-10-01): pass the page's current sort column
  // `field` ('' = unsorted) and direction; e.g. from useQuerySyncedSort, so
  // a sort restored from the URL shows on the headers. Left undefined, the
  // table tracks the last clicked header itself, as before.
  sortField: {
    type: String,
    default: undefined,
  },
  sortDir: {
    type: String as PropType<'asc' | 'desc'>,
    default: undefined,
  },
})

const { t } = useI18n()

// Fixed row count for the loading skeleton: doesn't need to match `perPage`,
// just needs to read as "a table's worth of rows" without layout jumping once
// real data (any length) replaces it.
const SKELETON_ROWS = 5

const paginatedRows = computed(() => {
  if (prop.serverPaginated) return prop.rows
  const start = (Math.max(prop.page, 1) - 1) * prop.perPage
  return prop.rows.slice(start, start + prop.perPage)
})

const selected = ref(prop.selectValue)
const isSelectAll = ref<boolean | 'indeterminate'>(false)

watch(
  () => prop.selectValue,
  (value) => {
    selected.value = value
  },
)

const emit = defineEmits([
  'update:page',
  'changePage',
  'changePerPage',
  'sort',
  'update:selectValue',
  'viewDetail',
  'edit',
  'delete',
  'convert',
  'deactivate',
  'restore',
  'addToCampaign',
  'revoke',
  'viewDeal',
  'viewLead',
  'viewCompany',
  // Row-menu shortcuts (useRowQuickActions; createQuote on the Deals table).
  'logActivity',
  'addTask',
  'createQuote',
  // Projects list: Close job (CrmCompleteProjectModal).
  'closeJob',
  // Ad campaigns list: the campaign's monthly spend (CrmAdSpendModal).
  'spend',
  // Empty state: the CTA button (when no `emptyActionTo`), and the filtered
  // variant's Clear filters button.
  'emptyAction',
  'clearFilters',
])

const emptyStateProps = computed(() => ({
  title: prop.emptyTitle,
  description: prop.emptyDescription,
  icon: prop.emptyIcon,
  actionLabel: prop.emptyActionLabel,
  actionTo: prop.emptyActionTo,
  filtered: prop.filtered,
}))

watch(
  () => selected.value,
  (value) => {
    if (selected.value.length > 0 && selected.value.length !== prop.rows.length) {
      isSelectAll.value = 'indeterminate'
    } else if (selected.value.length === prop.rows.length) {
      isSelectAll.value = true
    } else if (selected.value.length === 0) {
      isSelectAll.value = false
    }
    emit('update:selectValue', value)
  },
  { deep: true },
)

const onSelectAll = (val: boolean | 'indeterminate') => {
  selected.value = val ? [...prop.rows] : []
}

const toggleRowSelection = (row: TableRowData) => {
  const index = selected.value.indexOf(row)
  if (index > -1) {
    selected.value.splice(index, 1)
  } else {
    selected.value.push(row)
  }
}

// Mobile rows render the selection checkbox and action menu beside the
// row's text rather than as entries of their own.
const actionColumn = computed(() => prop.columns.find(e => e.type === TABLE_CARD_TYPE.ACTION))
const hasSelectColumn = computed(() => prop.columns.some(e => e.type === TABLE_CARD_TYPE.SELECTED))
// The phone's compact row: which column is the title/subtitle/chips/meta
// (useTableMobileLayout). Empty cells drop out instead of showing "-",
// unless the page renders the cell itself (a `#cell-<field>` slot).
const slots = useSlots()
const mobileLayout = computed(() => mobileRowLayout(prop.columns))
const showsOnMobile = (column: TableDataColumn, row: TableRowData) =>
  !!slots[`cell-${column.field}`] || hasMobileCellValue(row[column.field])
const mobileSubtitleColumns = (row: TableRowData) => mobileLayout.value.subtitle.filter(column => showsOnMobile(column, row))
const mobileChipColumns = (row: TableRowData) => mobileLayout.value.chips.filter(column => showsOnMobile(column, row))
const mobileMetaColumns = (row: TableRowData) => mobileLayout.value.meta.filter(column => showsOnMobile(column, row))

// Column widths: compact columns shrink to their content and long-text
// columns share the rest, so a table never shows a wide empty gap beside a
// small badge (e.g. Contacts' status column) while names and emails wrap.
//   - `fit` columns (and every ACTION/SELECTED/STATUS/toggle/checkbox/
//     updated-at column) take `width: 1%` + no wrap: exactly as wide as their
//     widest value or header. Use it for dates, money, counts, phone numbers.
//   - any other column's `width` is a minimum (`min-width`), not a fixed
//     width, so it can grow into the space the fit columns leave.
const FIT_TYPES: string[] = [
  TABLE_CARD_TYPE.ACTION,
  TABLE_CARD_TYPE.SELECTED,
  TABLE_CARD_TYPE.STATUS,
  TABLE_CARD_TYPE.TOGGLE_ACTION,
  TABLE_CARD_TYPE.CHECKBOX_ACTION,
  TABLE_CARD_TYPE.UPDATED_AT,
]
const fitsContent = (col: TableDataColumn) => col.fit ?? FIT_TYPES.includes(col.type ?? '')
// The record-name column (the one with `to`, else the first text column)
// keeps at least this much, so a report with many short columns can't
// squeeze names into a word per line.
const NAME_COLUMN_MIN_WIDTH = 180
const nameColumnField = computed(() => (prop.columns.find(col => col.to) ?? prop.columns.find(col => !fitsContent(col)))?.field)
const columnStyle = (col: TableDataColumn): string => {
  if (fitsContent(col)) return 'width: 1%'
  const min = col.width ?? (col.field === nameColumnField.value ? NAME_COLUMN_MIN_WIDTH : undefined)
  return min ? `min-width: ${min}px` : ''
}
// No wrapping anywhere inside a fit cell (plain text renders pre-wrap), its
// header included: a Thai header has no spaces, so a 1% column would break
// it mid-word over three lines ("ผู้ / ติดต่อ / หลัก").
const FIT_CELL_CLASS = 'whitespace-nowrap **:whitespace-nowrap'
const fitClass = (col: TableDataColumn) => (fitsContent(col) ? FIT_CELL_CLASS : '')

// `isBorderBottom: true` on an action marks it as the last item in its group;
// a divider renders after it (e.g. between "View Detail"/"Edit" and a
// destructive "Delete"/"Deactivate"). Nuxt UI's UDropdownMenu draws that
// divider automatically when `items` is an array of groups (array of arrays),
// so split the flat action list into groups at each isBorderBottom boundary.
type ActionMenuItem = { label: string, onSelect: () => void }
const getActionMenuItems = (col: TableDataColumn, row: TableRowData, _rowIndex: number) => {
  if (!col.actions) return []
  const visible = col.actions.filter(action => !action.hideIf || !action.hideIf(row))
  const groups: ActionMenuItem[][] = []
  let currentGroup: ActionMenuItem[] = []
  visible.forEach((action) => {
    currentGroup.push({
      label: action.label,
      onSelect: () => emit(action.emitName as never, row),
    })
    if (action.isBorderBottom) {
      groups.push(currentGroup)
      currentGroup = []
    }
  })
  if (currentGroup.length > 0) groups.push(currentGroup)
  return groups
}

const innerField = ref(prop.sortField ?? '')
const innerSortBy = ref<string>(prop.sortDir ?? 'desc')

watch(() => [prop.sortField, prop.sortDir] as const, ([field, dir]) => {
  if (field !== undefined) innerField.value = field
  if (dir !== undefined) innerSortBy.value = dir
})

const onSort = (field: string) => {
  innerSortBy.value = innerField.value === field && innerSortBy.value === 'asc' ? 'desc' : 'asc'
  innerField.value = field
  emit('sort', field, innerSortBy.value)
}

// For the sortable <th>'s aria-sort; only the active sort column reports a
// direction; the other sortable columns are "none".
const ariaSort = (field: string): 'ascending' | 'descending' | 'none' => {
  if (innerField.value !== field) return 'none'
  return innerSortBy.value === 'asc' ? 'ascending' : 'descending'
}

const sortIcon = (field: string): string => {
  if (innerField.value !== field) return 'material-symbols:unfold-more'
  return innerSortBy.value === 'asc' ? 'material-symbols:arrow-upward' : 'material-symbols:arrow-downward'
}

const onChangePage = (value: number) => {
  emit('changePage', value)
}

const onChangePerPage = (value: number) => {
  emit('changePerPage', value)
}

// Esc clears the current selection; Cmd/Ctrl+A selects every row on the
// current page; only while the table itself (not some unrelated input) has
// focus, and only when row selection is actually enabled.
const onTableKeydown = (event: KeyboardEvent) => {
  if (!prop.isShowSelect) return
  if (event.key === 'Escape' && selected.value.length > 0) {
    selected.value = []
  } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'a') {
    event.preventDefault()
    selected.value = [...prop.rows]
  }
}
</script>

<style scoped>
/* The phone row's title link covers the whole row (see the mobile template),
 * so a tap anywhere opens the record; the checkbox, chips and ⋮ menu sit
 * above it (relative z-[1]). */
.row-stretched-link::after {
  content: '';
  position: absolute;
  inset: 0;
}
</style>
