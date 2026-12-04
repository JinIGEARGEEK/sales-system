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

    <TableData
      :columns="stageColumns"
      :rows="stageRows"
      :total="stageRows.length"
      :total-page="1"
      :per-page="stageRows.length || 1"
      :page="1"
      :loading="loading"
      @edit="onEditStage"
      @delete="requestDeactivateStage"
    />
  </UCard>

  <CrmLeadStageModal
    v-model:open="stageModalOpen"
    :stage="editingStage"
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
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'
import { OVERVIEW_STALE_DAYS as DEFAULT_STALE_DAYS } from '~/composables/utils/usePipelineOverview'

// Admin CRUD for the Lead status list (/admin/lead-stages) — the same shape
// as ProspectStagesPanel, plus each status's meaning (qualified / parked /
// disqualified), which the rest of the app reads instead of the name.
defineProps<{
  loading: boolean
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const { activeBadge } = useActiveStatusBadge()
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

const meaningLabel = (stage: LeadStage) => {
  if (stage.is_qualified_stage) return t('admin.pipelineConfig.leadStages.meanings.qualified')
  if (stage.is_parked_stage) return t('admin.pipelineConfig.leadStages.meanings.parked')
  if (stage.is_disqualified_stage) return t('admin.pipelineConfig.leadStages.meanings.disqualified')
  return '-'
}

const stageRows = computed(() => [...leadStagesStore.items]
  .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
  .map(stage => ({
    ...stage,
    meaningLabel: meaningLabel(stage),
    // A Disqualified status is closed, so never stale — no threshold to show.
    staleDaysLabel: stage.is_disqualified_stage
      ? '—'
      : t('admin.pipelineConfig.staleDaysValue', { days: stage.stale_days ?? DEFAULT_STALE_DAYS })
        + (stage.stale_days ? '' : ` ${t('admin.pipelineConfig.staleDaysDefaultTag')}`),
    statusBadge: activeBadge(stage.is_active, t('admin.pipelineConfig.statusActive'), t('admin.pipelineConfig.statusInactive')),
  })))

const stageColumns = computed<TableDataColumn[]>(() => [
  { label: t('admin.pipelineConfig.leadStages.columns.name'), align: 'left', field: 'name' },
  { label: t('admin.pipelineConfig.leadStages.columns.sortOrder'), align: 'left', field: 'sort_order' },
  { label: t('admin.pipelineConfig.leadStages.columns.meaning'), align: 'left', field: 'meaningLabel' },
  { label: t('admin.pipelineConfig.staleDaysColumn'), align: 'left', field: 'staleDaysLabel' },
  { label: t('admin.pipelineConfig.leadStages.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  {
    label: t('admin.pipelineConfig.leadStages.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('admin.pipelineConfig.edit'), emitName: 'edit', isBorderBottom: true },
      { label: t('admin.pipelineConfig.deactivate'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])
</script>
