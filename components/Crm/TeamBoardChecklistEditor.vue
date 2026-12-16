<template>
  <!-- A card's checklist: tick, rename, delete and reorder (up/down buttons)
  items, add with Enter. Edits `TeamBoardChecklistDraft`s; the dialog sends
  checklistPayload(): new rows carry no id and get one from the API. -->
  <div class="flex flex-col gap-2" data-cy="team-card-checklist">
    <div class="flex items-center justify-between gap-2">
      <span class="text-sm font-medium">{{ t('crm.teamBoard.checklist.label') }}</span>
      <span v-if="progress" class="text-xs text-(--color-gray)" data-cy="team-card-checklist-progress">{{ t('crm.teamBoard.checklist.progress', progress) }}</span>
    </div>
    <div v-if="progress" class="h-1.5 overflow-hidden rounded-full bg-(--color-light-gray-2)" aria-hidden="true">
      <div class="h-full rounded-full bg-(--color-primary) transition-all" :style="{ width: `${(progress.done / progress.total) * 100}%` }" />
    </div>
    <ul v-if="modelValue.length" class="flex flex-col gap-1">
      <li v-for="(item, index) in modelValue" :key="item.key" class="flex items-center gap-1.5" data-cy="team-card-checklist-item">
        <UCheckbox
          :model-value="item.done"
          :aria-label="t('crm.teamBoard.checklist.toggle', { text: item.text })"
          data-cy="team-card-checklist-toggle"
          @update:model-value="setDone(index, $event === true)"
        />
        <UInput
          :model-value="item.text"
          size="sm"
          class="min-w-0 flex-1"
          :class="item.done ? 'line-through opacity-60' : ''"
          :maxlength="TEAM_BOARD_CHECKLIST_TEXT_MAX_LENGTH"
          :aria-label="t('crm.teamBoard.checklist.textLabel')"
          data-cy="team-card-checklist-text"
          @update:model-value="setText(index, String($event))"
          @keydown.enter.prevent
        />
        <UButton icon="material-symbols:arrow-upward" color="neutral" variant="ghost" size="xs" :disabled="index === 0" :aria-label="t('crm.teamBoard.checklist.moveUp', { text: item.text })" @click="move(index, index - 1)" />
        <UButton icon="material-symbols:arrow-downward" color="neutral" variant="ghost" size="xs" :disabled="index === modelValue.length - 1" :aria-label="t('crm.teamBoard.checklist.moveDown', { text: item.text })" @click="move(index, index + 1)" />
        <UButton icon="material-symbols:delete-outline" color="error" variant="ghost" size="xs" :aria-label="t('crm.teamBoard.checklist.remove', { text: item.text })" data-cy="team-card-checklist-remove" @click="remove(index)" />
      </li>
    </ul>
    <p v-else class="text-sm text-(--color-gray)">{{ t('crm.teamBoard.checklist.empty') }}</p>
    <div class="flex items-center gap-2">
      <UInput
        v-model="draft"
        size="sm"
        class="min-w-0 flex-1"
        :maxlength="TEAM_BOARD_CHECKLIST_TEXT_MAX_LENGTH"
        :placeholder="t('crm.teamBoard.checklist.itemPlaceholder')"
        :aria-label="t('crm.teamBoard.checklist.itemPlaceholder')"
        :disabled="full"
        data-cy="team-card-checklist-new"
        @keydown.enter.prevent="add"
      />
      <UButton icon="material-symbols:add" size="sm" color="neutral" variant="outline" :label="t('crm.teamBoard.checklist.add')" :disabled="full || !draft.trim()" data-cy="team-card-checklist-add" @click="add" />
    </div>
    <p v-if="full" class="text-xs text-(--color-gray)">{{ t('crm.teamBoard.checklist.full', { max: TEAM_BOARD_MAX_CHECKLIST_ITEMS }) }}</p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ modelValue: TeamBoardChecklistDraft[] }>()
const emit = defineEmits<{ 'update:modelValue': [value: TeamBoardChecklistDraft[]] }>()

const { t } = useI18n()
const draft = ref('')

const progress = computed(() => checklistProgress(props.modelValue))
const full = computed(() => props.modelValue.length >= TEAM_BOARD_MAX_CHECKLIST_ITEMS)

const replaceAt = (index: number, changes: Partial<TeamBoardChecklistDraft>) =>
  emit('update:modelValue', props.modelValue.map((item, i) => (i === index ? { ...item, ...changes } : item)))
const setDone = (index: number, done: boolean) => replaceAt(index, { done })
const setText = (index: number, text: string) => replaceAt(index, { text })
const remove = (index: number) => emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
const move = (from: number, to: number) => emit('update:modelValue', moveListItem(props.modelValue, from, to))
const add = () => {
  const text = draft.value.trim()
  if (!text || full.value) return
  emit('update:modelValue', [...props.modelValue, newChecklistDraft(text)])
  draft.value = ''
}
</script>
