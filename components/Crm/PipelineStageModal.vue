<template>
  <UModal :open="open" :title="stage ? t('admin.pipelineConfig.stages.editTitle') : t('admin.pipelineConfig.stages.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.name" :label="t('admin.pipelineConfig.stages.name')" name="name" rules="required" />
          <!-- The subtitle under the stage's name on the Kanban lanes;
               empty shows the built-in one (the placeholder), if any. -->
          <div class="flex flex-col gap-1">
            <InputText
              v-model="form.description"
              :label="t('admin.pipelineConfig.description')"
              :placeholder="builtInStageDescription(form.name.trim(), 'deal') || t('admin.pipelineConfig.descriptionPlaceholder')"
              name="description"
              rules="max:100"
              data-cy="stage-description"
            />
            <p class="text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.descriptionHint') }}</p>
          </div>
          <!-- No order input: stages are ordered by dragging them in the list
               (CRM Settings). A new one goes last (nextSortOrder). -->
          <!-- Optional per-stage stale threshold for the Overview Pipeline
          (FR-CRM-123); empty means the 14-day default. -->
          <!-- Hidden on a closed (terminal) stage, which is never stale. -->
          <div v-if="!form.is_won_stage && !form.is_lost_stage" class="flex flex-col gap-1">
            <InputText
              v-model="form.stale_days"
              type="number"
              :label="t('admin.pipelineConfig.staleDays')"
              :placeholder="t('admin.pipelineConfig.staleDaysPlaceholder')"
              name="stale_days"
              rules="integer|min_value:1|max_value:365"
            />
            <p class="text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.staleDaysHint') }}</p>
          </div>
          <div class="flex flex-col gap-2">
            <UCheckbox v-model="form.is_won_stage" :label="t('admin.pipelineConfig.stages.isWonStage')" />
            <UCheckbox v-model="form.is_lost_stage" :label="t('admin.pipelineConfig.stages.isLostStage')" />
            <UCheckbox v-model="form.is_active" :label="t('admin.pipelineConfig.stages.isActive')" />
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('admin.pipelineConfig.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('admin.pipelineConfig.save')" :loading="loading" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { builtInStageDescription } = usePipelineStageColors()

const props = defineProps<{
  open: boolean
  // Passing an existing PipelineStage switches this into edit mode.
  stage?: PipelineStage | null
  // A new stage's sort_order: after the last one (the panel works it out).
  nextSortOrder?: number
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: { name: string, sort_order: number, is_active: boolean, is_won_stage: boolean, is_lost_stage: boolean, stale_days: number | null, description: string | null }]
}>()

const emptyForm = () => ({
  name: props.stage?.name ?? '',
  sort_order: props.stage?.sort_order ?? props.nextSortOrder ?? 0,
  is_active: props.stage?.is_active ?? true,
  // Kept as text in the form so an empty field means "use the default".
  stale_days: props.stage?.stale_days ? String(props.stage.stale_days) : '',
  description: props.stage?.description ?? '',
  is_won_stage: props.stage?.is_won_stage ?? false,
  is_lost_stage: props.stage?.is_lost_stage ?? false,
})

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Awaits the caller's save: Save spins until it lands, the guard turns away
// a second click, and the dialog stays open (form intact) if the handler
// resolves `false` or throws.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false))
const onSubmit = guard(async () => {
  await submitAndClose({ ...form, stale_days: form.stale_days === '' ? null : Number(form.stale_days), description: form.description.trim() || null })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
