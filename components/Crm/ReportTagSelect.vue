<template>
  <!-- A report's company-tag filter: a dropdown of the active tags (it used
  to be a free-text box, "e.g. Tier 1", where a typo silently matched
  nothing). The page keeps its URL-synced string ref ('' = every tag); the
  'all' option is only this select's sentinel, since a select item can't
  have an empty value. -->
  <InputSelect
    :model-value="modelValue || ALL"
    :options="options"
    :aria-label="t('crm.reports.companyTagLabel')"
    name="companyTagFilter"
    data-cy="report-company-tag"
    @update:model-value="onUpdate"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const tagsStore = useTagsStore()

const ALL = 'all'

onMounted(() => {
  if (tagsStore.items.length === 0) tagsStore.fetchAll().catch(notifyApiError)
})

const options = computed<Select[]>(() => {
  const active = tagsStore.items.filter(item => item.status === 'active').map(item => ({ label: item.name, value: item.name }))
  // A tag from an older link (since deactivated, or not loaded yet) stays
  // listed so the select still shows what the report is filtered by.
  const current = props.modelValue
  const extra = current && !active.some(option => option.value === current) ? [{ label: current, value: current }] : []
  return [{ label: t('crm.reports.allCompanyTags'), value: ALL }, ...extra, ...active]
})

const onUpdate = (value: string | number | null) => {
  emit('update:modelValue', !value || value === ALL ? '' : String(value))
}
</script>
