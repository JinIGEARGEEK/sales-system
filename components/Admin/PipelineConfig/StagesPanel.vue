<template>
  <UCard :ui="GLASS_PANEL_UI">
    <template #header>
      <div class="flex items-center justify-between">
        <CardTitle>{{ t('admin.pipelineConfig.stages.heading') }}</CardTitle>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.stages.addStage')"
          icon="material-symbols:add"
          small
          fit-content
          @click="openAddStage"
        />
      </div>
    </template>

    <AdminPipelineConfigStageOrderList
      :rows="orderedStages"
      :loading="loading"
      :saving="reordering"
      data-cy="pipeline-stages-order"
      @move="moveStage"
      @edit="onEditStage"
      @deactivate="requestDeactivateStage"
    >
      <template #meta="{ row: stage }">
        <UBadge v-if="flagLabel(stage)" size="sm" color="neutral" variant="subtle">{{ flagLabel(stage) }}</UBadge>
        <span>{{ staleLabel(stage) }}</span>
        <UBadge v-if="!stage.is_active" size="sm" color="neutral" variant="outline">{{ t('admin.pipelineConfig.statusInactive') }}</UBadge>
      </template>
    </AdminPipelineConfigStageOrderList>
  </UCard>

  <CrmPipelineStageModal
    v-model:open="stageModalOpen"
    :stage="editingStage"
    :next-sort-order="nextSortOrder"
    @submit="onSubmitStage"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateStageOpen"
    :title="t('admin.pipelineConfig.stages.deactivate')"
    :body="t('admin.pipelineConfig.stages.deactivateConfirm')"
    :confirm-label="t('admin.pipelineConfig.deactivate')"
    confirm-color="warning"
    @confirm="confirmDeactivateStage"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'
import { OVERVIEW_STALE_DAYS as DEFAULT_STALE_DAYS } from '~/composables/utils/usePipelineOverview'

defineProps<{
  loading: boolean
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const pipelineStagesStore = usePipelineStagesStore()

// ── Pipeline stages ──────────────────────────────────────────────

const stageModalOpen = ref(false)
const editingStage = ref<PipelineStage | null>(null)

const openAddStage = () => {
  editingStage.value = null
  stageModalOpen.value = true
}
const onEditStage = (row: PipelineStage) => {
  editingStage.value = pipelineStagesStore.items.find(s => s.id === row.id) || null
  stageModalOpen.value = true
}

const onSubmitStage = async (payload: { name: string, sort_order: number, is_active: boolean, is_won_stage: boolean, is_lost_stage: boolean, stale_days: number | null, description: string | null }) => {
  try {
    if (editingStage.value) {
      await pipelineStagesStore.update(editingStage.value.id, payload)
    } else {
      await pipelineStagesStore.add(payload)
    }
    success(t('admin.pipelineConfig.stages.saveSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const { open: deactivateStageOpen, target: stageTarget, requestDelete: requestDeactivateStage, closeDelete: closeDeactivateStage } = useDeleteConfirm<PipelineStage>()
const confirmDeactivateStage = async () => {
  if (stageTarget.value) {
    try {
      await pipelineStagesStore.remove(stageTarget.value.id)
      success(t('admin.pipelineConfig.stages.deactivateSuccess'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDeactivateStage()
}

// Ordered by dragging the rows (or Move up/down, Alt+arrows): one full-record
// PATCH per row whose sort_order changes, shown at once, put back on a
// failure (useStageReorder). The API sets no ordering rule of its own.
const { rows: orderedStages, move: moveStage, saving: reordering, nextSortOrder } = useStageReorder<PipelineStage>({
  items: () => pipelineStagesStore.items,
  save: (row, sortOrder) => pipelineStagesStore.update(row.id, { name: row.name, sort_order: sortOrder, is_won_stage: row.is_won_stage, is_lost_stage: row.is_lost_stage, is_active: row.is_active } satisfies PipelineStageUpdatePayload),
  refresh: () => pipelineStagesStore.fetchAll(),
  successMessage: () => t('admin.pipelineConfig.order.saved'),
})

const flagLabel = (stage: PipelineStage) => [stage.is_won_stage ? t('admin.pipelineConfig.stages.wonBadge') : '', stage.is_lost_stage ? t('admin.pipelineConfig.stages.lostBadge') : ''].filter(Boolean).join(' / ')
// A closed stage is never stale; no threshold to show.
const staleLabel = (stage: PipelineStage) => (stage.is_won_stage || stage.is_lost_stage)
  ? ''
  : t('admin.pipelineConfig.staleAfter', { days: stage.stale_days ?? DEFAULT_STALE_DAYS })
    + (stage.stale_days ? '' : ` ${t('admin.pipelineConfig.staleDaysDefaultTag')}`)
</script>
