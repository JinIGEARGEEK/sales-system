<template>
  <CrmListPage
    page-key="marketing-content"
    phone-filters-collapsed
    :title="t('marketing.content.heading')"
    :description="t(isMaker ? 'marketing.content.subheadingMaker' : 'marketing.content.subheading')"
    :actions="headerActions"
    :filter-count="activeCount"
    :can-access="canAccess"
    @clear-filters="clearFilters"
  >
    <template #tabs><MarketingSectionTabs /></template>
    <template #filters>
      <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <div class="flex-1 sm:min-w-56">
          <InputText v-model="search" icon="material-symbols:search" :placeholder="t('marketing.content.searchPlaceholder')" name="search" data-cy="content-search" />
        </div>
        <div class="w-full sm:w-52">
          <InputSelect v-model="assignee" :options="assigneeOptions" :aria-label="t('marketing.content.filterAssignee')" name="assigneeFilter" data-cy="content-assignee-filter" />
        </div>
        <div class="w-full sm:w-44">
          <InputSelect v-model="format" :options="formatFilterOptions" :aria-label="t('marketing.content.filterFormat')" name="formatFilter" />
        </div>
        <UButton v-if="activeCount > 0" class="self-start sm:self-center" size="sm" icon="material-symbols:filter-alt-off-outline" variant="outline" color="neutral" :label="t('marketing.common.clearFilters')" @click="clearFilters" />
      </div>
    </template>

    <!-- Who has how much, and what is late. A click filters the board. -->
    <section v-if="workloads.length" class="mb-4" :aria-label="t('marketing.content.team')">
      <ul class="scrollbar-thin flex gap-2 overflow-x-auto pb-1.5" data-cy="content-team">
        <li v-for="row in workloads" :key="row.userId" class="shrink-0">
          <button
            type="button"
            class="flex h-full w-60 cursor-pointer flex-col gap-1 rounded-lg border bg-white p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
            :class="assignee === String(row.userId) ? 'border-(--color-primary) ring-1 ring-(--color-primary)' : 'border-(--color-card-border) hover:border-(--color-gray)'"
            :aria-pressed="assignee === String(row.userId)"
            :data-cy="`content-team-${row.userId}`"
            @click="toggleAssignee(row.userId)"
          >
            <span class="flex items-center justify-between gap-2 text-sm">
              <span class="truncate font-medium">{{ nameOf(row.userId) }}</span>
              <span class="shrink-0 text-xs text-(--color-gray)">{{ t('marketing.content.openCards', { count: row.open }) }}</span>
            </span>
            <span class="text-xs text-(--color-dark-gray)">{{ stagesText(row) }}</span>
            <span v-if="row.overdue.length" class="line-clamp-2 text-xs text-(--color-danger-text)">
              {{ t('marketing.content.overdueCards', { count: row.overdue.length, titles: row.overdue.map(card => card.title).join(', ') }) }}
            </span>
          </button>
        </li>
      </ul>
    </section>

    <TableEmpty
      v-if="!loading && shownCards.length === 0"
      icon="material-symbols:view-kanban-outline"
      :title="t('marketing.content.emptyTitle')"
      :description="t(isMaker ? 'marketing.content.emptyMaker' : 'marketing.content.emptyDescription')"
      :action-label="isMaker ? undefined : t('marketing.content.addIdea')"
      :filtered="activeCount > 0"
      @action="dialogs?.openAdd()"
      @clear-filters="clearFilters"
    />
    <MarketingContentBoard v-else :cards="shownCards" :loading="loading" :can-add="!isMaker" :busy-id="dialogs?.busyId" @open="card => dialogs?.openCard(card)" @next="card => dialogs?.next(card)" @add="dialogs?.openAdd()" />

    <template #modals>
      <MarketingContentDialogs ref="dialogs" />
      <MarketingContentSettingsModal v-model:open="settingsOpen" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_CONTENT_ROLES } from '~/constants/roles'

const { t } = useI18n()
useHead({ title: t('marketing.content.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_CONTENT_ROLES)
const { notifyApiError } = useApiErrorNotifier()
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const contentStore = useMarketingContentStore()
const teamMembersStore = useTeamMembersStore()
const { formatOptions, stageLabel } = useMarketingLabels()
const dialogs = useTemplateRef('dialogs')
const settingsOpen = ref(false)

// Operation makes the files: it reads the board and works on its own cards.
const isMaker = computed(() => userStore.effectiveRole === 'Operation')

// ── Filters (over the loaded cards, so the team strip keeps everyone) ──

const search = useQuerySyncedRef('search', '', 400)
const assignee = useQuerySyncedRef('assigned_to')
const format = useQuerySyncedRef('format')
const { activeCount, clear: clearFilters } = useListFilters({ search, filters: [{ ref: assignee }, { ref: format }] })

const nameOf = (id: number) => teamMembersStore.nameOrBlank(id) || `#${id}`
const assigneeOptions = computed<Select[]>(() => [
  { label: t('marketing.content.everyone'), value: 'all' },
  { label: t('marketing.content.mine'), value: 'mine' },
  ...teamMembersStore.optionsForRoles(MARKETING_CONTENT_ROLES).map(option => ({ label: option.label, value: String(option.value) })),
])
const formatFilterOptions = computed<Select[]>(() => [{ label: t('marketing.content.allFormats'), value: 'all' }, ...formatOptions.value])
const toggleAssignee = (userId: number) => {
  assignee.value = assignee.value === String(userId) ? 'all' : String(userId)
}

const boardCards = computed(() => contentStore.items.filter(card => card.stage !== 'dropped'))
const shownCards = computed(() => {
  const words = search.value.trim().toLowerCase()
  const userId = assignee.value === 'mine' ? userStore.id : assignee.value === 'all' ? null : Number(assignee.value)
  return boardCards.value.filter(card =>
    (!words || `${card.title} ${card.note}`.toLowerCase().includes(words))
    && (userId === null || card.assignee_ids.includes(userId))
    && (format.value === 'all' || card.format === format.value))
})

const workloads = computed(() => contentWorkloads(boardCards.value))
const stagesText = (row: ContentWorkload) => CONTENT_BOARD_STAGES.filter(stage => row.byStage[stage]).map(stage => `${stageLabel(stage)} ${row.byStage[stage]}`).join(' · ')

// ── Loading ────────────────────────────────────────────────────────────

const loading = ref(true)
const load = async () => {
  try {
    contentStore.items = await contentStore.fetchAll({ stage: CONTENT_BOARD_STAGES.join(','), posted_within_days: CONTENT_POSTED_WITHIN_DAYS })
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}

// `?card=<id>` (a bell notification) opens that card, then leaves the URL.
const openFromQuery = async () => {
  const id = Number(route.query.card)
  if (!route.query.card || !Number.isInteger(id) || id <= 0) return
  const { card: _card, ...query } = route.query
  router.replace({ query })
  await dialogs.value?.openById(id)
}
watch(() => route.query.card, (value) => {
  if (value && !loading.value) openFromQuery()
})

guardMounted(async () => {
  teamMembersStore.fetchAll().catch(notifyApiError)
  await load()
  await openFromQuery()
})

const headerActions = computed<CrmHeaderAction[]>(() => (isMaker.value
  ? []
  : [
      { key: 'settings', label: t('marketing.settings.open'), icon: 'material-symbols:settings-outline', dataCy: 'content-settings', onSelect: () => { settingsOpen.value = true } },
      { key: 'add', label: t('marketing.content.addIdea'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'content-add', onSelect: () => dialogs.value?.openAdd() },
    ]))
</script>
