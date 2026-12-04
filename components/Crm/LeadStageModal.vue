<template>
  <UModal :open="open" :title="stage ? t('admin.pipelineConfig.leadStages.editTitle') : t('admin.pipelineConfig.leadStages.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.name" :label="t('admin.pipelineConfig.leadStages.name')" name="name" rules="required|max:16" data-cy="lead-stage-name" />
          <!-- The subtitle under the status's lane on the Overview Pipeline;
               empty shows the built-in one (the placeholder), if any. -->
          <div class="flex flex-col gap-1">
            <InputText
              v-model="form.description"
              :label="t('admin.pipelineConfig.description')"
              :placeholder="builtInStageDescription(form.name.trim(), 'lead') || t('admin.pipelineConfig.descriptionPlaceholder')"
              name="description"
              rules="max:100"
              data-cy="stage-description"
            />
            <p class="text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.descriptionHint') }}</p>
          </div>
          <InputText v-model.number="form.sort_order" type="number" :label="t('admin.pipelineConfig.leadStages.sortOrder')" name="sort_order" rules="required" />
          <!-- What the status means to the rest of the app: where a Lead goes
               on conversion, what counts as closed or parked. One meaning per
               status; Qualified and Disqualified belong to one status each. -->
          <URadioGroup
            v-model="form.meaning"
            :items="meaningOptions"
            :legend="t('admin.pipelineConfig.leadStages.meaning')"
            data-cy="lead-stage-meaning"
          />
          <!-- Hidden on a closed status, which is never stale. -->
          <div v-if="form.meaning !== 'disqualified'" class="flex flex-col gap-1">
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
          <UCheckbox v-model="form.is_active" :label="t('admin.pipelineConfig.stages.isActive')" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('admin.pipelineConfig.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('admin.pipelineConfig.save')" :loading="loading" data-cy="lead-stage-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

type Meaning = 'normal' | 'qualified' | 'parked' | 'disqualified'

const { t } = useI18n()
const { builtInStageDescription } = usePipelineStageColors()
const { error } = useNotify()

const props = defineProps<{
  open: boolean
  // Passing an existing LeadStage switches this into edit mode.
  stage?: LeadStage | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: LeadStageUpdatePayload & { is_active: boolean, stale_days: number | null, description: string | null }]
}>()

const meaningOf = (stage?: LeadStage | null): Meaning => {
  if (stage?.is_qualified_stage) return 'qualified'
  if (stage?.is_parked_stage) return 'parked'
  if (stage?.is_disqualified_stage) return 'disqualified'
  return 'normal'
}

const meaningOptions = computed(() => (['normal', 'qualified', 'parked', 'disqualified'] as const).map(value => ({
  value,
  label: t(`admin.pipelineConfig.leadStages.meanings.${value}`),
  description: t(`admin.pipelineConfig.leadStages.meaningHints.${value}`),
})))

const emptyForm = () => ({
  name: props.stage?.name ?? '',
  sort_order: props.stage?.sort_order ?? 0,
  is_active: props.stage?.is_active ?? true,
  // Kept as text in the form so an empty field means "use the default".
  stale_days: props.stage?.stale_days ? String(props.stage.stale_days) : '',
  description: props.stage?.description ?? '',
  meaning: meaningOf(props.stage),
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// "Converted" is the Overview Pipeline's own lane for converted Leads — the
// API rejects it too, but it's cheap to catch here.
// A 422 (name taken, too long) is marked on its input.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', err => showApiFieldErrors(err))
const onSubmit = guard(async () => {
  const name = form.name.trim()
  if (name === 'Converted') {
    error(t('admin.pipelineConfig.leadStages.reservedNameError'))
    return
  }
  await submitAndClose({
    name,
    sort_order: Number(form.sort_order) || 0,
    is_active: form.is_active,
    is_qualified_stage: form.meaning === 'qualified',
    is_parked_stage: form.meaning === 'parked',
    is_disqualified_stage: form.meaning === 'disqualified',
    stale_days: form.meaning === 'disqualified' || form.stale_days === '' ? null : Number(form.stale_days),
    description: form.description.trim() || null,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
