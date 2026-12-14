<template>
  <p class="mb-4 text-sm text-(--color-gray)">{{ t('admin.pipelineConfig.customFields.hint') }}</p>

  <UCard v-for="entity in ENTITIES" :key="entity" class="mb-4" :ui="GLASS_PANEL_UI" :data-cy="`custom-fields-panel-${entity}`">
    <template #header>
      <div class="flex items-center justify-between">
        <CardTitle>{{ t(`admin.pipelineConfig.customFields.entities.${entity}`) }}</CardTitle>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.customFields.addField')"
          icon="material-symbols:add"
          small
          fit-content
          :data-cy="`custom-field-add-${entity}`"
          @click="openAdd(entity)"
        />
      </div>
    </template>

    <TableData
      :columns="columns"
      :rows="rowsFor(entity)"
      :total="rowsFor(entity).length"
      :total-page="1"
      :per-page="rowsFor(entity).length || 1"
      :page="1"
      :loading="loading"
      :empty-title="t('admin.pipelineConfig.customFields.noFields')"
      :empty-description="t('admin.pipelineConfig.customFields.noFieldsHint')"
      empty-icon="material-symbols:dynamic-form-outline"
      @edit="onEdit"
      @delete="requestDeactivate"
    />
  </UCard>

  <CrmCustomFieldModal
    v-model:open="modalOpen"
    :definition="editing"
    :entity="addEntity"
    @submit="onSubmit"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateOpen"
    :title="t('admin.pipelineConfig.customFields.deactivate')"
    :body="t('admin.pipelineConfig.customFields.deactivateConfirm')"
    :confirm-label="t('admin.pipelineConfig.deactivate')"
    confirm-color="warning"
    @confirm="confirmDeactivate"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'

// Admin CRUD for custom field definitions (FR-CRM-081), one card per record
// type. Delete deactivates (the API keeps stored values), hence "Deactivate".
defineProps<{
  loading: boolean
}>()

const ENTITIES: CustomFieldEntity[] = ['deal', 'company', 'contact']

const { t } = useI18n()
const { success, error } = useNotify()
const { activeBadge } = useActiveStatusBadge()
const store = useCustomFieldsStore()

const modalOpen = ref(false)
const editing = ref<CustomFieldDefinition | null>(null)
const addEntity = ref<CustomFieldEntity>('deal')

const openAdd = (entity: CustomFieldEntity) => {
  editing.value = null
  addEntity.value = entity
  modalOpen.value = true
}
const onEdit = (row: CustomFieldDefinition) => {
  editing.value = store.items.find(d => d.id === row.id) || null
  modalOpen.value = true
}

const onSubmit = async (payload: CustomFieldDefinitionCreatePayload & { is_active: boolean }) => {
  try {
    if (editing.value) {
      const { entity: _entity, key: _key, type: _type, ...changes } = payload
      await store.update(editing.value.id, changes)
    } else {
      await store.add(payload)
    }
    success(t('admin.pipelineConfig.customFields.saveSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return submitFailure(err)
  }
}

const { open: deactivateOpen, target, requestDelete: requestDeactivate, closeDelete } = useDeleteConfirm<CustomFieldDefinition>()
const confirmDeactivate = async () => {
  if (target.value) {
    try {
      await store.remove(target.value.id)
      success(t('admin.pipelineConfig.customFields.deactivateSuccess'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}

const rowsFor = (entity: CustomFieldEntity) => store.forEntity(entity).map(def => ({
  ...def,
  typeLabel: t(`admin.pipelineConfig.customFields.types.${def.type}`)
    + (def.type === 'select' && def.options?.length ? ` (${def.options.join(', ')})` : ''),
  requiredLabel: def.required ? t('admin.pipelineConfig.customFields.requiredYes') : '-',
  statusBadge: activeBadge(def.is_active, t('admin.pipelineConfig.statusActive'), t('admin.pipelineConfig.statusInactive')),
}))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('admin.pipelineConfig.customFields.columns.label'), align: 'left', field: 'label' },
  { label: t('admin.pipelineConfig.customFields.columns.key'), align: 'left', field: 'key', fit: true },
  { label: t('admin.pipelineConfig.customFields.columns.type'), align: 'left', field: 'typeLabel' },
  { label: t('admin.pipelineConfig.customFields.columns.required'), align: 'left', field: 'requiredLabel', fit: true },
  { label: t('admin.pipelineConfig.customFields.columns.sortOrder'), align: 'left', field: 'sort_order', fit: true },
  { label: t('admin.pipelineConfig.customFields.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  {
    label: t('admin.pipelineConfig.customFields.columns.action'),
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
