<template>
  <UCard class="mb-4" :ui="GLASS_PANEL_UI">
    <template #header>
      <div class="flex items-center justify-between">
        <CardTitle>{{ t('admin.pipelineConfig.prospectStages.heading') }}</CardTitle>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.prospectStages.addStage')"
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
      data-cy="prospect-stages-order"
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

  <CrmProspectStageModal
    v-model:open="stageModalOpen"
    :stage="editingStage"
    :next-sort-order="nextSortOrder"
    @submit="onSubmitStage"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateStageOpen"
    :title="t('admin.pipelineConfig.deactivate')"
    :body="t('admin.pipelineConfig.prospectStages.deactivateConfirm')"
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
const prospectStagesStore = useProspectStagesStore()

const stageModalOpen = ref(false)
const editingStage = ref<ProspectStage | null>(null)

const openAddStage = () => {
  editingStage.value = null
  stageModalOpen.value = true
}
const onEditStage = (row: ProspectStage) => {
  editingStage.value = prospectStagesStore.items.find(s => s.id === row.id) || null
  stageModalOpen.value = true
}

const onSubmitStage = async (payload: { name: string, sort_order: number, is_active: boolean, is_disqualified_stage: boolean, stale_days: number | null, description: string | null }) => {
  try {
    if (editingStage.value) {
      await prospectStagesStore.update(editingStage.value.id, payload)
    } else {
      await prospectStagesStore.add(payload)
    }
    success(t('admin.pipelineConfig.prospectStages.saveSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const { open: deactivateStageOpen, target: stageTarget, requestDelete: requestDeactivateStage, closeDelete: closeDeactivateStage } = useDeleteConfirm<ProspectStage>()
const confirmDeactivateStage = async () => {
  if (stageTarget.value) {
    try {
      await prospectStagesStore.remove(stageTarget.value.id)
      success(t('admin.pipelineConfig.prospectStages.deactivateSuccess'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDeactivateStage()
}

// Ordered by dragging the rows (or Move up/down, Alt+arrows): one full-record
// PATCH per row whose sort_order changes, shown at once, put back on a
// failure (useStageReorder). The API sets no ordering rule of its own.
const { rows: orderedStages, move: moveStage, saving: reordering, nextSortOrder } = useStageReorder<ProspectStage>({
  items: () => prospectStagesStore.items,
  save: (row, sortOrder) => prospectStagesStore.update(row.id, { name: row.name, sort_order: sortOrder, is_disqualified_stage: row.is_disqualified_stage, is_active: row.is_active } satisfies ProspectStageUpdatePayload),
  refresh: () => prospectStagesStore.fetchAll(),
  successMessage: () => t('admin.pipelineConfig.order.saved'),
})

const flagLabel = (stage: ProspectStage) => stage.is_disqualified_stage ? t('admin.pipelineConfig.prospectStages.disqualifiedBadge') : ''
// A closed stage is never stale; no threshold to show.
const staleLabel = (stage: ProspectStage) => (stage.is_disqualified_stage)
  ? ''
  : t('admin.pipelineConfig.staleAfter', { days: stage.stale_days ?? DEFAULT_STALE_DAYS })
    + (stage.stale_days ? '' : ` ${t('admin.pipelineConfig.staleDaysDefaultTag')}`)
</script>
