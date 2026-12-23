<template>
  <CrmListPage
    page-key="team-board"
    phone-filters-collapsed
    :title="t('crm.teamBoard.heading')"
    :description="t('crm.teamBoard.subheading')"
    :actions="headerActions"
    :filter-count="activeFilterCount"
    :can-access="canAccess"
    @clear-filters="clearFilters"
  >
    <template #filters>
      <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <div class="flex-1 sm:min-w-56">
          <InputText v-model="search" icon="material-symbols:search" :placeholder="t('crm.teamBoard.searchPlaceholder')" name="search" />
        </div>
        <div class="w-full sm:w-48">
          <InputSelect v-model="assigneeFilter" :options="assigneeOptions" :aria-label="t('crm.teamBoard.filterAssignee')" name="assigneeFilter" />
        </div>
        <div class="w-full sm:w-44">
          <InputSelect v-model="priorityFilter" :options="priorityOptions" :aria-label="t('crm.teamBoard.filterPriority')" name="priorityFilter" />
        </div>
        <div class="w-full sm:w-44">
          <InputSelect v-model="labelFilter" :options="labelOptions" :aria-label="t('crm.teamBoard.filterLabel')" name="labelFilter" data-cy="team-board-label-filter" />
        </div>
        <div class="flex items-center gap-1" role="group" :aria-label="t('crm.teamBoard.filterDue')" data-cy="team-board-due-filter">
          <UButton
            v-for="option in TEAM_BOARD_DUE_FILTERS"
            :key="option"
            size="sm"
            color="neutral"
            :variant="dueFilter === option ? 'solid' : 'outline'"
            :label="t(`crm.teamBoard.dueFilter.${option}`)"
            :aria-pressed="dueFilter === option"
            :data-cy="`team-board-due-${option}`"
            @click="() => { dueFilter = option }"
          />
        </div>
        <UButton
          v-if="activeFilterCount > 0"
          class="self-start sm:self-center"
          size="sm"
          icon="material-symbols:filter-alt-off-outline"
          variant="outline"
          color="neutral"
          :label="t('crm.teamBoard.clearFilters')"
          data-cy="team-board-clear-filters"
          @click="clearFilters"
        />
      </div>
    </template>

    <ContainerTemplate>
      <TableEmpty
        v-if="!loading && boardCards.length === 0"
        icon="material-symbols:dashboard-outline"
        :title="t('crm.teamBoard.emptyTitle')"
        :description="t('crm.teamBoard.emptyDescription')"
        :action-label="t('crm.teamBoard.addCard')"
        :filtered="activeFilterCount > 0"
        @action="openAdd()"
        @clear-filters="clearFilters"
      />
      <CrmPipelineBoard
        v-else
        :columns="columns"
        :items="boardCards"
        :loading="loading"
        :lane-colors="laneColors"
        :lane-descriptions="laneDescriptions"
        allow-quick-add
        @move="onMove"
        @select="openEdit"
        @add-in-column="openAdd"
      >
        <template #card="{ item }">
          <CrmTeamBoardCardFace :card="item" />
        </template>
        <!-- Done lanes hide cards finished long ago; this lifts that (and
        puts it back), for the session. -->
        <template #column-footer="{ column }">
          <div v-if="lanesStore.isDone(String(column.value))" class="px-1 pt-1">
            <UButton
              size="xs"
              color="neutral"
              variant="ghost"
              block
              :icon="showOlder ? 'material-symbols:history-toggle-off' : 'material-symbols:history'"
              :label="showOlder ? t('crm.teamBoard.showRecentOnly') : t('crm.teamBoard.showOlder')"
              :title="showOlder ? undefined : t('crm.teamBoard.doneTrimmedHint', { days: TEAM_BOARD_DONE_WITHIN_DAYS })"
              data-cy="team-board-toggle-older"
              @click="toggleOlder"
            />
          </div>
        </template>
      </CrmPipelineBoard>
    </ContainerTemplate>

    <template #modals>
      <CrmTeamBoardCardModal
        v-model:open="modalOpen"
        :card="editingCard"
        :default-status="newCardStatus"
        :label-suggestions="labelSuggestions"
        :can-delete="!!editingCard && canDeleteTeamBoardCard(editingCard, userStore.id, hasRole(...MANAGER_ROLES))"
        @submit="onCreate"
        @update="onUpdate"
        @delete="askDelete"
      />
      <CrmConfirmDeleteModal
        v-model:open="deleteOpen"
        :title="t('crm.teamBoard.confirmDeleteTitle')"
        :body="t('crm.teamBoard.confirmDeleteBody', { title: deletingCard?.title ?? '' })"
        @confirm="onDelete"
      />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES, TEAM_BOARD_ROLES } from '~/constants/roles'

const { t } = useI18n()
useHead({ title: t('crm.teamBoard.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...TEAM_BOARD_ROLES)
const { hasRole } = useRole()
const { success, error, info } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const route = useRoute()
const router = useRouter()
const teamBoardStore = useTeamBoardStore()
const teamMembersStore = useTeamMembersStore()
const lanesStore = useTeamBoardLanesStore()
const userStore = useUserStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()
const { columns, descriptions: laneDescriptions, colors: laneColors } = useTeamBoardLanes()

// ── Filters (server-side, query-synced like the Tasks page) ────────────

const search = useQuerySyncedRef('search', '', 400)
const assigneeFilter = useQuerySyncedRef('assigned_to')
const priorityFilter = useQuerySyncedRef('priority')
const labelFilter = useQuerySyncedRef('label')
const dueFilter = useQuerySyncedRef<TeamBoardDueFilter>('due', 'all', 0, TEAM_BOARD_DUE_FILTERS)

// "My cards" first, then the usual everyone / unassigned / each member.
const assigneeOptions = computed<Select[]>(() => {
  const [all, ...rest] = teamMemberFilterOptions.value
  return [...(all ? [all] : []), { label: t('crm.teamBoard.mine'), value: 'mine' }, ...rest]
})
const priorityOptions = computed<Select[]>(() => [
  { label: t('crm.teamBoard.allPriorities'), value: 'all' },
  ...TEAM_BOARD_PRIORITIES.map(value => ({ value, label: t(`crm.teamBoard.priority.${value}`) })),
])

// The labels in use (also the card dialog's suggestions).
const labelSuggestions = ref<string[]>([])
const loadLabels = () => teamBoardStore.fetchLabels().then((labels) => { labelSuggestions.value = labels }).catch(() => {})
const labelOptions = computed<Select[]>(() => [
  { label: t('crm.teamBoard.allLabels'), value: 'all' },
  // The URL may name a label no card has any more: keep it selectable.
  ...(labelFilter.value !== 'all' && !labelSuggestions.value.includes(labelFilter.value) ? [{ label: labelFilter.value, value: labelFilter.value }] : []),
  ...labelSuggestions.value.map(label => ({ label, value: label })),
])

const activeFilterCount = computed(() => (search.value ? 1 : 0)
  + (assigneeFilter.value !== 'all' ? 1 : 0)
  + (priorityFilter.value !== 'all' ? 1 : 0)
  + (labelFilter.value !== 'all' ? 1 : 0)
  + (dueFilter.value !== 'all' ? 1 : 0))
const clearFilters = () => {
  search.value = ''
  assigneeFilter.value = 'all'
  priorityFilter.value = 'all'
  labelFilter.value = 'all'
  dueFilter.value = 'all'
}

// Done lanes only load recently finished cards (the API drops older ones);
// "Show older done cards" lifts that, remembered while the page stays open.
const showOlder = ref(false)
const toggleOlder = () => {
  showOlder.value = !showOlder.value
  refresh()
}

const buildParams = () => ({
  q: search.value || undefined,
  ...(assigneeFilter.value === 'mine'
    ? { mine: true }
    : { assigned_to: assigneeFilter.value !== 'all' ? assigneeFilter.value : undefined }),
  priority: priorityFilter.value !== 'all' ? priorityFilter.value : undefined,
  label: labelFilter.value !== 'all' ? labelFilter.value : undefined,
  due: dueFilter.value !== 'all' ? dueFilter.value : undefined,
  done_within_days: showOlder.value ? undefined : TEAM_BOARD_DONE_WITHIN_DAYS,
})

// ── Board ──────────────────────────────────────────────────────────────

const loading = ref(true)
const boardCards = computed(() => teamBoardStore.items.map(toBoardCard))

// Only the latest fetch may write `items`: a slow earlier one (a keystroke's
// search) must not overwrite a newer answer.
let fetchSeq = 0
const refresh = async () => {
  const seq = ++fetchSeq
  try {
    const cards = await teamBoardStore.fetchAll(buildParams())
    if (seq === fetchSeq) teamBoardStore.items = cards
  } catch (err) {
    if (seq === fetchSeq) notifyApiError(err, refresh)
  } finally {
    if (seq === fetchSeq) loading.value = false
  }
}

guardMounted(async () => {
  teamMembersStore.fetchAll().catch(notifyApiError)
  loadLabels()
  // The lanes first: the columns and the done/overdue rules come from them.
  await lanesStore.ensureLoaded()
  await refresh()
  await openCardFromQuery()
})

let searchDebounce: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchDebounce)
  searchDebounce = setTimeout(refresh, 400)
})
// A select change fetches at once and supersedes a pending search fetch
// (Clear filters resets all of them in one tick).
watch([assigneeFilter, priorityFilter, labelFilter, dueFilter], () => {
  clearTimeout(searchDebounce)
  refresh()
})

// ── Move (drag, keyboard Shift + arrows, "Move to…" menu, phone select) ──

const onMove = async (item: TeamBoardBoardCard, status: string, position?: number) => {
  const target = status as TeamBoardStatus
  if (target === item.status && position === undefined) return
  // Optimistic: the card jumps at once; a failed move puts it back.
  const before = teamBoardStore.previewMove(item.id, target, position)
  try {
    const { rebalanced } = await teamBoardStore.move(item.id, target, position)
    // A repeating card entering a done lane makes the API create the next
    // one (the move answers only the moved card): reload to show it.
    const createdNext = !!before && before.recurrence !== 'none' && lanesStore.isDone(target) && !lanesStore.isDone(before.status)
    // The lane was renumbered server-side: the other cards' positions are stale.
    if (rebalanced || createdNext) await refresh()
    if (createdNext) info(t('crm.teamBoard.recurringNext'))
  } catch (err) {
    if (before) teamBoardStore.replace(before)
    // The board may be stale (the lane gone, the card moved by someone else):
    // offer a reload with the API's reason.
    error(getApiErrorMessage(err, t('crm.teamBoard.moveError')), { label: t('crm.teamBoard.reloadBoard'), onClick: refresh })
  }
}

// ── Add / edit / delete ────────────────────────────────────────────────

const modalOpen = ref(false)
// The dialog edits the store's copy, so a saved change, a comment count or a
// file count shows in it at once.
const editingId = ref<number | null>(null)
const editingCard = computed(() => (editingId.value === null ? null : teamBoardStore.items.find(card => card.id === editingId.value) ?? null))
const newCardStatus = ref<TeamBoardStatus>(lanesStore.defaultKey)

const openAdd = (lane?: string) => {
  editingId.value = null
  newCardStatus.value = lane ?? lanesStore.defaultKey
  modalOpen.value = true
}
const openEdit = (item: { id: number }) => {
  editingId.value = item.id
  modalOpen.value = true
}

// `?card=<id>` (a bell notification) opens that card; the param is dropped
// afterwards so a refresh or Back doesn't reopen it. A done card older than
// the board's window is not loaded: look for it with the older ones included.
const openCardFromQuery = async () => {
  const raw = route.query.card
  const id = Number(Array.isArray(raw) ? raw[0] : raw)
  if (!raw || !Number.isFinite(id) || id <= 0) return
  const rest = { ...route.query }
  delete rest.card
  router.replace({ query: rest })
  if (!teamBoardStore.items.some(card => card.id === id) && !showOlder.value) {
    showOlder.value = true
    await refresh()
  }
  if (teamBoardStore.items.some(card => card.id === id)) openEdit({ id })
  else info(t('crm.teamBoard.cardNotFound'))
}
// The same notification clicked while the board is already open.
watch(() => route.query.card, (value) => {
  if (value && !loading.value) openCardFromQuery()
})

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'add', label: t('crm.teamBoard.addCard'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'team-board-add', onSelect: () => openAdd() },
])

// A saved card that the active filters would hide (assigned to someone else
// while "My cards" is on) disappears at the next refresh; the toast still
// says it was saved, which is what happened.
const onCreate = async (payload: TeamBoardCreatePayload) => {
  try {
    await teamBoardStore.add(payload)
    success(t('crm.teamBoard.addCardSuccess'))
    if (payload.labels?.length) loadLabels()
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const onUpdate = async (payload: TeamBoardPatchPayload) => {
  const card = editingCard.value
  if (!card) return
  const changes = teamBoardChanges(payload, card)
  if (Object.keys(changes).length === 0) return
  try {
    await teamBoardStore.patch(card.id, changes)
    success(t('crm.teamBoard.editCardSuccess'))
    if (changes.labels) loadLabels()
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const deleteOpen = ref(false)
const deletingCard = ref<TeamBoardCard | null>(null)
const askDelete = (card: TeamBoardCard) => {
  deletingCard.value = card
  deleteOpen.value = true
}
const onDelete = async () => {
  const card = deletingCard.value
  if (!card) return
  try {
    await teamBoardStore.remove(card.id)
    success(t('crm.teamBoard.deleteCardSuccess'))
    modalOpen.value = false
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    deleteOpen.value = false
  }
}
</script>
