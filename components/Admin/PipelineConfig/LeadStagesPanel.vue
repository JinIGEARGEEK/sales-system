<template>
  <UCard class="mb-4" :ui="GLASS_PANEL_UI" data-cy="lead-stages-panel">
    <template #header>
      <div class="flex items-center justify-between gap-3">
        <div>
          <CardTitle>{{ t('admin.pipelineConfig.leadStages.heading') }}</CardTitle>
          <p class="text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.leadStages.hint') }}</p>
        </div>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.leadStages.addStage')"
          icon="material-symbols:add"
          small
          fit-content
          data-cy="lead-stage-add"
          @click="openAddStage"
        />
      </div>
    </template>

    <AdminPipelineConfigStageOrderList
      :rows="orderedStages"
      :loading="loading"
      :saving="reordering"
      data-cy="lead-stages-order"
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

  <CrmLeadStageModal
    v-model:open="stageModalOpen"
    :stage="editingStage"
    :next-sort-order="nextSortOrder"
    @submit="onSubmitStage"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateStageOpen"
    :title="t('admin.pipelineConfig.deactivate')"
    :body="t('admin.pipelineConfig.leadStages.deactivateConfirm')"
    :confirm-label="t('admin.pipelineConfig.deactivate')"
    confirm-color="warning"
    @confirm="confirmDeactivateStage"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'
import { OVERVIEW_STALE_DAYS as DEFAULT_STALE_DAYS } from '~/composables/utils/usePipelineOverview'

// Admin CRUD for the Lead status list (/admin/lead-stages): the same shape
// as ProspectStagesPanel, plus each status's meaning (qualified / parked /
// disqualified), which the rest of the app reads instead of the name.
defineProps<{
  loading: boolean
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const leadStagesStore = useLeadStagesStore()

const stageModalOpen = ref(false)
const editingStage = ref<LeadStage | null>(null)

const openAddStage = () => {
  editingStage.value = null
  stageModalOpen.value = true
}
const onEditStage = (row: LeadStage) => {
  editingStage.value = leadStagesStore.items.find(s => s.id === row.id) || null
  stageModalOpen.value = true
}

const onSubmitStage = async (payload: LeadStageUpdatePayload) => {
  try {
    if (editingStage.value) {
      await leadStagesStore.update(editingStage.value.id, payload)
    } else {
      await leadStagesStore.add(payload)
    }
    success(t('admin.pipelineConfig.leadStages.saveSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return submitFailure(err)
  }
}

const { open: deactivateStageOpen, target: stageTarget, requestDelete: requestDeactivateStage, closeDelete: closeDeactivateStage } = useDeleteConfirm<LeadStage>()
const confirmDeactivateStage = async () => {
  if (stageTarget.value) {
    try {
      await leadStagesStore.remove(stageTarget.value.id)
      success(t('admin.pipelineConfig.leadStages.deactivateSuccess'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDeactivateStage()
}

// Ordered by dragging the rows (or Move up/down, Alt+arrows): one full-record
// PATCH per row whose sort_order changes, shown at once, put back on a
// failure (useStageReorder). The API sets no ordering rule of its own.
const { rows: orderedStages, move: moveStage, saving: reordering, nextSortOrder } = useStageReorder<LeadStage>({
  items: () => leadStagesStore.items,
  save: (row, sortOrder) => leadStagesStore.update(row.id, { name: row.name, sort_order: sortOrder, is_qualified_stage: row.is_qualified_stage, is_disqualified_stage: row.is_disqualified_stage, is_parked_stage: row.is_parked_stage, is_active: row.is_active } satisfies LeadStageUpdatePayload),
  refresh: () => leadStagesStore.fetchAll(),
  successMessage: () => t('admin.pipelineConfig.order.saved'),
})

const flagLabel = (stage: LeadStage) => leadStageMeaning(stage) === 'normal' ? '' : t(`admin.pipelineConfig.leadStages.meanings.${leadStageMeaning(stage)}`)
// A closed stage is never stale; no threshold to show.
const staleLabel = (stage: LeadStage) => (stage.is_disqualified_stage)
  ? ''
  : t('admin.pipelineConfig.staleAfter', { days: stage.stale_days ?? DEFAULT_STALE_DAYS })
    + (stage.stale_days ? '' : ` ${t('admin.pipelineConfig.staleDaysDefaultTag')}`)
</script>
