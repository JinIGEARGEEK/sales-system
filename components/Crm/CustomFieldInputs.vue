<template>
  <!-- Grid cells for the parent form's own grid (no wrapper), so custom
       inputs line up with the built-in ones. -->
  <template v-if="definitions.length > 0 || retired.length > 0">
    <p class="mt-2 text-sm font-medium md:col-span-2" :data-cy="`custom-fields-${entity}`">
      {{ t('crm.components.customFields.heading') }}
    </p>
    <template v-for="def in definitions" :key="def.id">
      <InputTextarea
        v-if="def.type === 'long_text'"
        class="md:col-span-2"
        :model-value="textValue(def.key)"
        :label="def.label"
        :name="customFieldName(def.key)"
        :rules="customFieldRules(def)"
        rows="4"
        :data-cy="`custom-field-${def.key}`"
        @update:model-value="set(def.key, $event)"
      />
      <InputSelect
        v-else-if="def.type === 'select'"
        :model-value="textValue(def.key) || null"
        :options="selectOptions(def)"
        :label="def.label"
        :placeholder="t('crm.components.customFields.selectPlaceholder')"
        :name="customFieldName(def.key)"
        :rules="customFieldRules(def)"
        :disable="disabled"
        :data-cy="`custom-field-${def.key}`"
        @update:model-value="set(def.key, $event == null ? '' : String($event))"
      />
      <InputDatePicker
        v-else-if="def.type === 'date'"
        :model-value="textValue(def.key)"
        :label="def.label"
        :name="customFieldName(def.key)"
        :rules="customFieldRules(def)"
        :disable="disabled"
        :data-cy="`custom-field-${def.key}`"
        @update:model-value="set(def.key, $event)"
      />
      <!-- A checkbox has no wrapper input of its own; still a vee-validate
           <Field>, so a 422 on it shows under it like any other input. -->
      <Field
        v-else-if="def.type === 'checkbox'"
        v-slot="{ errors }"
        :model-value="modelValue[def.key] === true"
        :name="customFieldName(def.key)"
      >
        <div class="flex flex-col justify-end gap-1 pb-2">
          <UCheckbox
            :model-value="modelValue[def.key] === true"
            :label="def.label"
            :disabled="disabled"
            :data-cy="`custom-field-${def.key}`"
            @update:model-value="set(def.key, $event === true)"
          />
          <p v-if="errors.length" class="text-xs text-(--color-danger-text)">{{ errors[0] }}</p>
        </div>
      </Field>
      <InputText
        v-else
        :model-value="textValue(def.key)"
        :type="def.type === 'number' ? 'number' : 'text'"
        :label="def.label"
        :name="customFieldName(def.key)"
        :rules="customFieldRules(def)"
        :disable="disabled"
        :data-cy="`custom-field-${def.key}`"
        @update:model-value="set(def.key, $event == null ? '' : String($event))"
      />
    </template>

    <!-- Values the record still holds for a definition an Admin retired:
         read-only, and never sent back (the API keeps them). -->
    <div v-if="retired.length > 0" class="md:col-span-2" data-cy="custom-fields-retired">
      <p class="mb-1 text-xs text-(--color-gray)">{{ t('crm.components.customFields.retiredHint') }}</p>
      <dl class="grid grid-cols-1 gap-x-4 gap-y-1 text-sm md:grid-cols-2">
        <div v-for="item in retired" :key="item.key" class="flex justify-between gap-2">
          <dt class="text-(--color-gray)">{{ item.label }}</dt>
          <dd>{{ item.value }}</dd>
        </div>
      </dl>
    </div>
  </template>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Renders an entity's active custom field definitions as vee-validate
// <Field>-based inputs for a create/edit form (FR-CRM-081). v-model is the
// form's `custom_fields` (CustomFieldFormValues); see useCustomFields.ts for
// turning it into the API payload. Each input is named `custom_fields.<key>`,
// the API's 422 field key, so useApiFieldErrors puts errors on it.
const props = withDefaults(defineProps<{
  entity: CustomFieldEntity
  modelValue: CustomFieldFormValues
  // The record's stored values, to list retired (deactivated) fields it
  // still holds; omit on a create form.
  stored?: CustomFieldValues | null
  disabled?: boolean
}>(), {
  stored: null,
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: CustomFieldFormValues]
}>()

const { t } = useI18n()
const store = useCustomFieldsStore()
const { definitions } = useCustomFields(props.entity)
const display = useCustomFieldDisplay()

const textValue = (key: string): string => {
  const value = props.modelValue[key]
  return typeof value === 'string' ? value : ''
}

const set = (key: string, value: string | boolean) => {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

// A stored value no longer among the options (an Admin removed it) stays
// selectable, so opening the record doesn't blank it — the API accepts it
// unchanged.
const selectOptions = (def: CustomFieldDefinition): Select[] => {
  const options = (def.options ?? []).map(o => ({ label: o, value: o }))
  const current = textValue(def.key)
  return current && !options.some(o => o.value === current) ? [...options, { label: current, value: current }] : options
}

const retired = computed(() => Object.entries(props.stored ?? {})
  .map(([key, value]) => ({ def: store.byKey(props.entity, key), key, value }))
  .filter(item => item.def && !item.def.is_active)
  .map(item => ({ key: item.key, label: item.def!.label, value: display(item.def!, item.value) }))
  .filter(item => item.value !== ''))
</script>
