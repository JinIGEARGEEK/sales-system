<template>
  <UCard class="mb-4" :ui="GLASS_PANEL_UI" data-cy="team-board-lanes-panel">
    <template #header>
      <div class="flex items-center justify-between gap-3">
        <div>
          <CardTitle>{{ t('admin.pipelineConfig.teamBoardLanes.heading') }}</CardTitle>
          <p class="text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.teamBoardLanes.hint') }}</p>
        </div>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.teamBoardLanes.addStage')"
          icon="material-symbols:add"
          small
          fit-content
          data-cy="team-lane-add"
          @click="openAddLane"
        />
      </div>
    </template>

    <AdminPipelineConfigStageOrderList
      :rows="orderedLanes"
      :loading="loading"
      :saving="reordering"
      data-cy="team-board-lanes-order"
      @move="moveLane"
      @edit="onEditLane"
      @deactivate="requestDeactivateLane"
    >
      <template #meta="{ row: lane }">
        <span class="inline-block size-3 rounded-full ring-1 ring-black/10" :style="{ backgroundColor: laneColorOrDefault(lane.color) }" aria-hidden="true" />
        <UBadge v-if="lane.is_done" size="sm" color="neutral" variant="subtle">{{ t('admin.pipelineConfig.teamBoardLanes.done') }}</UBadge>
        <span v-if="lane.description" class="truncate">{{ lane.description }}</span>
        <UBadge v-if="!lane.is_active" size="sm" color="neutral" variant="outline">{{ t('admin.pipelineConfig.statusInactive') }}</UBadge>
      </template>
    </AdminPipelineConfigStageOrderList>
  </UCard>

  <CrmTeamBoardLaneModal
    v-model:open="laneModalOpen"
    :lane="editingLane"
    @submit="onSubmitLane"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateLaneOpen"
    :title="t('admin.pipelineConfig.deactivate')"
    :body="t('admin.pipelineConfig.teamBoardLanes.deactivateConfirm')"
    :confirm-label="t('admin.pipelineConfig.deactivate')"
    confirm-color="warning"
    @confirm="confirmDeactivateLane"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Admin CRUD for the Team Board's lanes (/admin/team-board-lanes): the same
// shape as LeadStagesPanel. A lane carries a colour, a subtitle and whether it
// is a done lane (what the board reads instead of a lane's name).
defineProps<{
  loading: boolean
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const lanesStore = useTeamBoardLanesStore()
const { laneErrorMessage } = useTeamBoardLanes()

const laneModalOpen = ref(false)
const editingLane = ref<TeamBoardLane | null>(null)

const openAddLane = () => {
  editingLane.value = null
  laneModalOpen.value = true
}
const onEditLane = (row: TeamBoardLane) => {
  editingLane.value = lanesStore.items.find(lane => lane.id === row.id) || null
  laneModalOpen.value = true
}

const onSubmitLane = async (payload: TeamBoardLaneUpdatePayload) => {
  try {
    if (editingLane.value) {
      await lanesStore.update(editingLane.value.id, { ...payload, sort_order: editingLane.value.sort_order })
    } else {
      const { name, description, color, is_done } = payload
      await lanesStore.add({ name, description, color, is_done })
    }
    success(t('admin.pipelineConfig.teamBoardLanes.saveSuccess'))
  } catch (err) {
    error(laneErrorMessage(err))
    return submitFailure(err)
  }
}

const { open: deactivateLaneOpen, target: laneTarget, requestDelete: requestDeactivateLane, closeDelete: closeDeactivateLane } = useDeleteConfirm<TeamBoardLane>()
const confirmDeactivateLane = async () => {
  if (laneTarget.value) {
    try {
      await lanesStore.remove(laneTarget.value.id)
      success(t('admin.pipelineConfig.teamBoardLanes.deactivateSuccess'))
    } catch (err) {
      error(laneErrorMessage(err))
    }
  }
  closeDeactivateLane()
}

// Ordered by dragging the rows (or Move up/down, Alt+arrows): one full-record
// PUT per row whose sort_order changes (useStageReorder).
const { rows: orderedLanes, move: moveLane, saving: reordering } = useStageReorder<TeamBoardLane>({
  items: () => lanesStore.items,
  save: (row, sortOrder) => lanesStore.update(row.id, { name: row.name, description: row.description, color: row.color, is_done: row.is_done, is_active: row.is_active, sort_order: sortOrder } satisfies TeamBoardLaneUpdatePayload),
  refresh: () => lanesStore.fetchAll(true),
  successMessage: () => t('admin.pipelineConfig.order.saved'),
})
</script>
