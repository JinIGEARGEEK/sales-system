<template>
  <!-- Several team members at once, all equal: a USelectMenu (multiple) that
  lists who may own a Task, and the picked people below as removable chips.
  Past `max` the unpicked rows are disabled and a hint says why. A member
  already on the record stays listed even if no longer eligible. -->
  <div class="flex flex-col gap-2" data-cy="team-member-multi-select">
    <InputFormField
      v-slot="{ field, errors, fieldId, errorId }"
      :model-value="modelValue.join(',')"
      :name="name"
      :label="label ?? t('crm.components.teamMemberMultiSelect.label')"
      :data-cy="dataCy"
    >
      <USelectMenu
        v-bind="field"
        :id="fieldId"
        :model-value="modelValue"
        :items="items"
        multiple
        value-key="value"
        label-key="label"
        :size="size"
        :search-input="{ placeholder: t('crm.components.teamMemberMultiSelect.search') }"
        :placeholder="placeholder ?? t('crm.components.teamMemberMultiSelect.placeholder')"
        :aria-invalid="errors.length > 0"
        :aria-describedby="errors.length ? errorId : undefined"
        :aria-label="label ?? t('crm.components.teamMemberMultiSelect.label')"
        :data-cy="dataCy"
        class="w-full"
        @update:model-value="onPick($event as unknown as Array<number | string>)"
      >
        <template #default>
          <span class="truncate text-(--color-gray)">
            {{ modelValue.length ? t('crm.components.teamMemberMultiSelect.selected', { count: modelValue.length }) : (placeholder ?? t('crm.components.teamMemberMultiSelect.placeholder')) }}
          </span>
        </template>
      </USelectMenu>
    </InputFormField>
    <p class="-mt-1 text-xs" :class="full ? 'text-(--color-warning-text,var(--color-gray))' : 'text-(--color-gray)'" :data-cy="`${dataCy}-hint`">
      {{ full ? t('crm.components.teamMemberMultiSelect.full', { max }) : t('crm.components.teamMemberMultiSelect.hint', { max }) }}
    </p>
    <ul v-if="modelValue.length" class="flex flex-wrap gap-1.5" :aria-label="label ?? t('crm.components.teamMemberMultiSelect.label')">
      <li v-for="id in modelValue" :key="id">
        <UBadge color="primary" variant="subtle" size="md" class="gap-1 pr-1" :data-cy="`${dataCy}-chip`">
          {{ nameOf(id) }}
          <button
            type="button"
            class="flex size-4 cursor-pointer items-center justify-center rounded-full hover:bg-black/10"
            :aria-label="t('crm.components.teamMemberMultiSelect.remove', { name: nameOf(id) })"
            :data-cy="`${dataCy}-remove`"
            @click="remove(id)"
          >
            <UIcon name="material-symbols:close" class="size-3.5" />
          </button>
        </UBadge>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  modelValue: number[]
  name?: string
  label?: string
  placeholder?: string
  max?: number
  size?: 'xs' | 'sm' | 'md' | 'lg'
  // Who is offered instead of everyone a Task can go to (the content board).
  roles?: Role[]
  dataCy?: string
}>(), { name: '', label: undefined, placeholder: undefined, max: TEAM_BOARD_MAX_ASSIGNEES, size: 'md', roles: undefined, dataCy: 'team-member-multi' })
const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const teamMembersStore = useTeamMembersStore()

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const full = computed(() => props.modelValue.length >= props.max)
const nameOf = (id: number) => teamMembersStore.nameOrBlank(id) || `#${id}`

// Eligible members plus whoever is already picked (a since-ineligible one
// stays listed and removable); past the cap the unpicked ones are disabled.
const items = computed(() => {
  const options = props.roles ? teamMembersStore.optionsForRoles(props.roles) : teamMembersStore.taskAssigneeOptions
  const eligible = options.map(option => ({ label: option.label, value: Number(option.value) }))
  const extra = props.modelValue
    .filter(id => !eligible.some(option => option.value === id))
    .map(id => ({ label: nameOf(id), value: id }))
  return [...eligible, ...extra].map(option => ({
    ...option,
    disabled: full.value && !props.modelValue.includes(option.value),
  }))
})

// Keeps the order people were added in (the API stores it).
const onPick = (picked: Array<number | string>) => {
  const ids = picked.map(Number)
  const kept = props.modelValue.filter(id => ids.includes(id))
  const added = ids.filter(id => !kept.includes(id))
  emit('update:modelValue', [...kept, ...added].slice(0, props.max))
}
const remove = (id: number) => emit('update:modelValue', props.modelValue.filter(existing => existing !== id))
</script>
