<template>
  <CrmListPage
    page-key="team-board"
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
        :lane-colors="TEAM_BOARD_LANE_COLORS"
        :lane-descriptions="laneDescriptions"
        allow-quick-add
        @move="onMove"
        @select="openEdit"
        @add-in-column="openAdd"
      >
        <template #card="{ item }">
          <CrmTeamBoardCardFace :card="item" />
        </template>
      </CrmPipelineBoard>
    </ContainerTemplate>

    <template #modals>
      <CrmTeamBoardCardModal
        v-model:open="modalOpen"
        :card="editingCard"
        :default-status="newCardStatus"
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
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const teamBoardStore = useTeamBoardStore()
const teamMembersStore = useTeamMembersStore()
const userStore = useUserStore()
const teamMemberFilterOptions = useTeamMemberFilterOptions()

// ── Filters (server-side, query-synced like the Tasks page) ────────────

const search = useQuerySyncedRef('search', '', 400)
const assigneeFilter = useQuerySyncedRef('assigned_to')
const priorityFilter = useQuerySyncedRef('priority')

// "My cards" first, then the usual everyone / unassigned / each member.
const assigneeOptions = computed<Select[]>(() => {
  const [all, ...rest] = teamMemberFilterOptions.value
  return [...(all ? [all] : []), { label: t('crm.teamBoard.mine'), value: 'mine' }, ...rest]
})
const priorityOptions = computed<Select[]>(() => [
  { label: t('crm.teamBoard.allPriorities'), value: 'all' },
  ...TEAM_BOARD_PRIORITIES.map(value => ({ value, label: t(`crm.teamBoard.priority.${value}`) })),
])

const activeFilterCount = computed(() => (search.value ? 1 : 0) + (assigneeFilter.value !== 'all' ? 1 : 0) + (priorityFilter.value !== 'all' ? 1 : 0))
const clearFilters = () => {
  search.value = ''
  assigneeFilter.value = 'all'
  priorityFilter.value = 'all'
}

const buildParams = () => ({
  q: search.value || undefined,
  ...(assigneeFilter.value === 'mine'
    ? { mine: true }
    : { assigned_to: assigneeFilter.value !== 'all' ? assigneeFilter.value : undefined }),
  priority: priorityFilter.value !== 'all' ? priorityFilter.value : undefined,
})

// ── Board ──────────────────────────────────────────────────────────────

const loading = ref(true)
const columns = computed<Select[]>(() => TEAM_BOARD_STATUSES.map(value => ({ value, label: t(`crm.teamBoard.lanes.${value}`) })))
const laneDescriptions = computed(() => Object.fromEntries(TEAM_BOARD_STATUSES.map(value => [value, t(`crm.teamBoard.laneDescriptions.${value}`)])))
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

guardMounted(() => {
  refresh()
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

let searchDebounce: ReturnType<typeof setTimeout> | undefined
watch(search, () => {
  clearTimeout(searchDebounce)
  searchDebounce = setTimeout(refresh, 400)
})
// A select change fetches at once and supersedes a pending search fetch
// (Clear filters resets all three in one tick).
watch([assigneeFilter, priorityFilter], () => {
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
    // The lane was renumbered server-side: the other cards' positions are stale.
    if (rebalanced) await refresh()
  } catch (err) {
    if (before) teamBoardStore.replace(before)
    notifyApiError(err)
  }
}

// ── Add / edit / delete ────────────────────────────────────────────────

const modalOpen = ref(false)
const editingCard = ref<TeamBoardCard | null>(null)
const newCardStatus = ref<TeamBoardStatus>(TEAM_BOARD_DEFAULT_STATUS)

const openAdd = (lane?: string) => {
  editingCard.value = null
  newCardStatus.value = (lane as TeamBoardStatus | undefined) ?? TEAM_BOARD_DEFAULT_STATUS
  modalOpen.value = true
}
const openEdit = (item: TeamBoardBoardCard) => {
  editingCard.value = item
  modalOpen.value = true
}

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
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const onUpdate = async (payload: TeamBoardPatchPayload) => {
  const card = editingCard.value
  if (!card) return
  const changes = changedKeys(payload, card)
  if (Object.keys(changes).length === 0) return
  try {
    await teamBoardStore.patch(card.id, changes)
    success(t('crm.teamBoard.editCardSuccess'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

// PATCH sends only what differs from the saved card, so an untouched field
// is never rewritten (and never fails validation the user didn't cause).
const changedKeys = (payload: TeamBoardPatchPayload, card: TeamBoardCard): TeamBoardPatchPayload => {
  const changes: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(payload)) {
    if (value !== card[key as keyof TeamBoardCard]) changes[key] = value
  }
  return changes as TeamBoardPatchPayload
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
