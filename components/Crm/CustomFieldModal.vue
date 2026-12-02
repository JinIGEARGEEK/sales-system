<template>
  <UModal
    :open="open"
    :title="definition ? t('admin.pipelineConfig.customFields.editTitle') : t('admin.pipelineConfig.customFields.addTitle')"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputSelect
            v-model="form.entity"
            :options="entityOptions"
            :label="t('admin.pipelineConfig.customFields.entity')"
            name="entity"
            rules="required"
            :disable="isEdit"
            data-cy="custom-field-entity"
          />
          <InputText
            v-model="form.label"
            :label="t('admin.pipelineConfig.customFields.label')"
            name="label"
            rules="required|max:100"
            data-cy="custom-field-label"
          />
          <div>
            <InputText
              :model-value="form.key"
              :label="t('admin.pipelineConfig.customFields.key')"
              name="key"
              rules="required|max:50"
              :disable="isEdit"
              data-cy="custom-field-key"
              @update:model-value="onKeyInput"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.customFields.keyHint') }}</p>
          </div>
          <div>
            <InputSelect
              v-model="form.type"
              :options="typeOptions"
              :label="t('admin.pipelineConfig.customFields.type')"
              name="type"
              rules="required"
              :disable="isEdit"
              data-cy="custom-field-type"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.customFields.typeHint') }}</p>
          </div>
          <div v-if="form.type === 'select'">
            <InputTextarea
              v-model="form.options"
              :label="t('admin.pipelineConfig.customFields.options')"
              :placeholder="t('admin.pipelineConfig.customFields.optionsPlaceholder')"
              name="options"
              rules="required"
              rows="5"
              data-cy="custom-field-options"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.customFields.optionsHint') }}</p>
          </div>
          <InputText
            v-model.number="form.sort_order"
            type="number"
            :label="t('admin.pipelineConfig.customFields.sortOrder')"
            name="sort_order"
            rules="required|integer"
          />
          <div class="flex flex-col gap-2">
            <UCheckbox
              v-model="form.required"
              :label="t('admin.pipelineConfig.customFields.required')"
              :disabled="form.type === 'checkbox'"
              :description="form.type === 'checkbox' ? t('admin.pipelineConfig.customFields.requiredCheckboxHint') : undefined"
              data-cy="custom-field-required"
            />
            <UCheckbox v-model="form.is_active" :label="t('admin.pipelineConfig.customFields.isActive')" />
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('admin.pipelineConfig.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('admin.pipelineConfig.save')" :loading="loading" data-cy="custom-field-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Add/Edit a custom field definition (FR-CRM-081). entity, key and type are
// fixed once created (the API answers 422 "immutable"), so they're read-only
// when editing. The parent handler toasts its own error and returns
// submitFailure(err): a 422 (e.g. key "duplicate") lands on its input here.
const props = defineProps<{
  open: boolean
  definition?: CustomFieldDefinition | null
  // The entity a new field starts on (the card the Add button was in).
  entity?: CustomFieldEntity
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: CustomFieldDefinitionCreatePayload & { is_active: boolean }]
}>()

const { t } = useI18n()

const ENTITIES: CustomFieldEntity[] = ['deal', 'company', 'contact']
const TYPES: CustomFieldType[] = ['text', 'long_text', 'number', 'date', 'select', 'checkbox']
const entityOptions = computed<Select[]>(() => ENTITIES.map(value => ({ value, label: t(`admin.pipelineConfig.customFields.entities.${value}`) })))
const typeOptions = computed<Select[]>(() => TYPES.map(value => ({ value, label: t(`admin.pipelineConfig.customFields.types.${value}`) })))

const isEdit = computed(() => Boolean(props.definition))

const emptyForm = () => ({
  entity: (props.definition?.entity ?? props.entity ?? 'deal') as CustomFieldEntity,
  key: props.definition?.key ?? '',
  label: props.definition?.label ?? '',
  type: (props.definition?.type ?? 'text') as CustomFieldType,
  // One option per line in the textarea.
  options: (props.definition?.options ?? []).join('\n'),
  required: props.definition?.required ?? false,
  sort_order: props.definition?.sort_order ?? 0,
  is_active: props.definition?.is_active ?? true,
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

// Keys are lowercase letters, digits and _ (API: ^[a-z][a-z0-9_]{0,49}$) —
// typed characters are folded into that shape as you go.
const onKeyInput = (value: string | number | null) => {
  form.key = String(value ?? '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').slice(0, 50)
}

// A checkbox can't be required (the API rejects it).
watch(() => form.type, (type) => {
  if (type === 'checkbox') form.required = false
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const submitAndClose = useAwaitableSubmit<[CustomFieldDefinitionCreatePayload & { is_active: boolean }]>(() => onUpdateOpen(false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    entity: form.entity,
    key: form.key,
    label: form.label.trim(),
    type: form.type,
    options: form.type === 'select' ? form.options.split('\n').map(o => o.trim()).filter(Boolean) : null,
    required: form.type === 'checkbox' ? false : form.required,
    sort_order: Number(form.sort_order) || 0,
    is_active: form.is_active,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
