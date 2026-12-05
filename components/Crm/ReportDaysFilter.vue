<template>
  <!-- A report's "N days" threshold in the compact filter bar: a short
  inline lead-in, a narrow number box and the unit on one 32px line
  ("Idle at least [14] days"), instead of a long label stacked above a
  full-width box. `label` is the field's full accessible name. -->
  <div class="flex items-center gap-2 text-sm text-(--color-gray)" :data-cy="dataCy">
    <span class="shrink-0" aria-hidden="true">{{ prefix }}</span>
    <InputText
      :model-value="modelValue"
      type="number"
      :aria-label="label"
      :name="name"
      class="w-20"
      @update:model-value="emit('update:modelValue', String($event ?? ''))"
    />
    <span class="shrink-0" aria-hidden="true">{{ t('crm.reports.daysUnit') }}</span>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  modelValue: string
  // Shown before the box, e.g. "Idle at least".
  prefix: string
  // Accessible name (not shown), e.g. "Days with no activity (at least)".
  label: string
  name: string
  dataCy?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useI18n()
</script>
