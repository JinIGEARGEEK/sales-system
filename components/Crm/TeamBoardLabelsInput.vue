<template>
  <!-- A card's labels as removable chips plus a text box: type and press
  Enter or comma to add (the API takes at most 5, 30 characters each, unique
  without regard to case), x removes one, and labels already used on the
  board are offered below. -->
  <div class="flex flex-col gap-2" data-cy="team-card-labels-input">
    <InputText
      v-model="draft"
      :label="t('crm.teamBoard.labels.label')"
      :placeholder="t('crm.teamBoard.labels.placeholder')"
      name="label_draft"
      data-cy="team-card-label-draft"
      @keydown="onKeydown"
      @blur="commitDraft"
    />
    <p class="-mt-1 text-xs" :class="problem ? 'text-(--color-danger-text)' : 'text-(--color-gray)'" :role="problem ? 'alert' : undefined">
      {{ problem ? problemText : t('crm.teamBoard.labels.hint', { max: TEAM_BOARD_MAX_LABELS, length: TEAM_BOARD_LABEL_MAX_LENGTH }) }}
    </p>
    <ul v-if="modelValue.length" class="flex flex-wrap gap-1.5" :aria-label="t('crm.teamBoard.labels.label')">
      <li v-for="label in modelValue" :key="label">
        <UBadge color="primary" variant="subtle" size="md" class="gap-1 pr-1" data-cy="team-card-label-chip">
          {{ label }}
          <button
            type="button"
            class="flex size-4 cursor-pointer items-center justify-center rounded-full hover:bg-black/10"
            :aria-label="t('crm.teamBoard.labels.remove', { label })"
            data-cy="team-card-label-remove"
            @click="remove(label)"
          >
            <UIcon name="material-symbols:close" class="size-3.5" />
          </button>
        </UBadge>
      </li>
    </ul>
    <div v-if="offered.length" class="flex flex-wrap items-center gap-1.5">
      <span class="text-xs text-(--color-gray)">{{ t('crm.teamBoard.labels.suggestions') }}</span>
      <button
        v-for="label in offered"
        :key="label"
        type="button"
        class="cursor-pointer rounded-full border border-(--color-light-gray-2) px-2 py-0.5 text-xs hover:bg-(--color-light-gray-1)"
        :aria-label="`${t('crm.teamBoard.labels.add')}: ${label}`"
        data-cy="team-card-label-suggestion"
        @click="add(label)"
      >
        {{ label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  modelValue: string[]
  // Labels in use on the board (GET /team-board/labels).
  suggestions?: string[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: string[]] }>()

const { t } = useI18n()
const draft = ref('')
const problem = ref<TeamBoardLabelProblem | null>(null)

const problemText = computed(() => problem.value && problem.value !== 'empty'
  ? t(`crm.teamBoard.labels.problem.${problem.value}`, { max: TEAM_BOARD_MAX_LABELS, length: TEAM_BOARD_LABEL_MAX_LENGTH })
  : '')

const offered = computed(() => (props.suggestions ?? [])
  .filter(label => !props.modelValue.some(existing => existing.toLowerCase() === label.toLowerCase()))
  .slice(0, 8))

const add = (text: string) => {
  const result = addTeamBoardLabel(props.modelValue, text)
  problem.value = result.problem && result.problem !== 'empty' ? result.problem : null
  if (!result.problem) {
    emit('update:modelValue', result.labels)
    draft.value = ''
  }
  return !result.problem
}
const remove = (label: string) => {
  problem.value = null
  emit('update:modelValue', props.modelValue.filter(item => item !== label))
}

// Enter or a comma commits what is typed (Enter must not submit the dialog's form).
const onKeydown = (event: KeyboardEvent) => {
  if (event.key !== 'Enter' && event.key !== ',') return
  event.preventDefault()
  if (draft.value.trim()) add(draft.value.replace(/,/g, ''))
}
// Leaving the box with text in it keeps the label instead of dropping it.
const commitDraft = () => {
  if (draft.value.trim()) add(draft.value.replace(/,/g, ''))
}
</script>
