<template>
  <InputSelect
    :model-value="modelValue"
    :options="options"
    :label="label ?? t('crm.components.teamMemberSelect.label')"
    :placeholder="placeholder ?? t('crm.components.teamMemberSelect.placeholder')"
    :name="name"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const teamMembersStore = useTeamMembersStore()

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const props = defineProps<{
  modelValue: string
  name?: string
  label?: string
  placeholder?: string
  // A Task's assignee: Operation may own Tasks (not Deals/Leads/Prospects).
  forTask?: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

// Only members who may own a record (no Production, the API's 422), plus
// whoever the form already holds so an edit still shows a legacy owner.
// Anyone may pick anyone: handing work on is allowed and audited (2026-12-05).
const options = computed(() => {
  const base = props.forTask ? teamMembersStore.taskAssigneeOptions : teamMembersStore.assigneeOptions
  return base.some(option => option.value === props.modelValue)
    ? base
    : [...base, ...teamMembersStore.options.filter(option => option.value === props.modelValue)]
})
</script>
