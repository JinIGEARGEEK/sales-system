<template>
  <UModal
    :open="open"
    :title="card ? t('crm.teamBoard.modal.editTitle') : t('crm.teamBoard.modal.addTitle')"
    :ui="{ content: 'max-w-3xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <!-- An existing card gets Comments / Files / History next to the form
      (a new card has nothing to attach them to yet). -->
      <TabStrip v-if="card" v-model="activeTab" class="mb-4" :items="tabItems" data-cy="team-card-tabs" />

      <Form v-show="activeTab === 'details'" ref="formRef">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.title" :label="t('crm.teamBoard.modal.title')" name="title" rules="required" data-cy="team-card-title" />
          <CrmRichTextEditor v-model="form.description" :label="t('crm.teamBoard.modal.description')" name="description" rows="3" :mentions="false" :hint="false" data-cy="team-card-description" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputSelect v-model="form.priority" :options="priorityOptions" :label="t('crm.teamBoard.modal.priority')" name="priority" rules="required" />
            <InputDatePicker v-model="form.due_date" :label="t('crm.teamBoard.modal.dueDate')" name="due_date" data-cy="team-card-due-date" />
          </div>
          <CrmTeamMemberMultiSelect v-model="form.assignee_ids" name="assignee_ids" :label="t('crm.teamBoard.modal.assignees')" data-cy="team-card-assignees" />
          <!-- A new card lands in the lane whose "Add card" opened this; the
          lane of an existing card changes by moving it on the board. -->
          <InputSelect
            v-if="!card"
            v-model="form.status"
            :options="laneOptions"
            :label="t('crm.teamBoard.modal.status')"
            name="status"
            rules="required"
          />
          <div class="flex flex-col gap-1">
            <InputSelect
              v-model="form.recurrence"
              :options="recurrenceOptions"
              :label="t('crm.teamBoard.recurrenceLabel')"
              name="recurrence"
              :disable="!form.due_date"
              data-cy="team-card-recurrence"
            />
            <p class="text-xs text-(--color-gray)" data-cy="team-card-recurrence-hint">
              {{ form.due_date ? t('crm.teamBoard.recurrenceHint') : t('crm.teamBoard.recurrenceNeedsDue') }}
            </p>
          </div>
          <CrmTeamBoardLabelsInput v-model="form.labels" :suggestions="labelSuggestions" />
          <CrmTeamBoardChecklistEditor v-model="form.checklist" />
        </div>
      </Form>

      <CrmTeamBoardComments v-if="card && activeTab === 'comments'" :card-id="card.id" />
      <CrmTeamBoardFiles v-else-if="card && activeTab === 'files'" :card-id="card.id" />
      <CrmTeamBoardHistory v-else-if="card && activeTab === 'history'" :card-id="card.id" />
    </template>
    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <ButtonPrimary
          v-if="card && canDelete"
          :label="t('crm.teamBoard.modal.delete')"
          color="error"
          outline
          data-cy="team-card-delete"
          @click="emit('delete', card)"
        />
        <span v-else />
        <div class="flex gap-3">
          <ButtonPrimary :label="activeTab === 'details' ? t('crm.teamBoard.modal.cancel') : t('crm.teamBoard.modal.close')" cancel data-cy="team-card-cancel" @click="onUpdateOpen(false)" />
          <ButtonPrimary v-if="activeTab === 'details'" :label="t('crm.teamBoard.modal.save')" :loading="loading" data-cy="team-card-save" @click="onSave" />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t, te } = useI18n()
const lanesStore = useTeamBoardLanesStore()
const { columns: laneColumns } = useTeamBoardLanes()

const props = defineProps<{
  open: boolean
  // An existing card switches this into edit mode (prefilled, no lane picker);
  // the parent decides add vs. update on submit, like AddTaskModal's `task`.
  card?: TeamBoardCard | null
  // The lane a new card starts in (the "Add card" of that lane).
  defaultStatus?: TeamBoardStatus
  // Whether the viewer may delete `card` (its creator or a manager).
  canDelete?: boolean
  // Labels in use on the board, offered under the labels box.
  labelSuggestions?: string[]
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: TeamBoardCreatePayload]
  update: [payload: TeamBoardPatchPayload]
  delete: [card: TeamBoardCard]
}>()

const priorityOptions = computed<Select[]>(() => TEAM_BOARD_PRIORITIES.map(value => ({ value, label: t(`crm.teamBoard.priority.${value}`) })))
const recurrenceOptions = computed<Select[]>(() => TEAM_BOARD_RECURRENCES.map(value => ({ value, label: t(`crm.teamBoard.recurrence.${value}`) })))
const laneOptions = computed<Select[]>(() => laneColumns.value)

const activeTab = ref('details')
const tabItems = computed(() => [
  { label: t('crm.teamBoard.tabs.details'), value: 'details' },
  { label: `${t('crm.teamBoard.tabs.comments')}${props.card?.comment_count ? ` (${props.card.comment_count})` : ''}`, value: 'comments' },
  { label: `${t('crm.teamBoard.tabs.files')}${props.card?.attachment_count ? ` (${props.card.attachment_count})` : ''}`, value: 'files' },
  { label: t('crm.teamBoard.tabs.history'), value: 'history' },
])

const emptyForm = () => ({
  title: props.card?.title ?? '',
  description: props.card?.description ?? '',
  priority: (props.card?.priority ?? 'medium') as string,
  due_date: props.card?.due_date ?? '',
  assignee_ids: [...(props.card?.assignee_ids ?? [])] as number[],
  status: (props.card?.status ?? props.defaultStatus ?? lanesStore.defaultKey) as string,
  recurrence: (props.card?.recurrence ?? 'none') as string,
  labels: [...(props.card?.labels ?? [])] as string[],
  checklist: checklistDrafts(props.card?.checklist) as TeamBoardChecklistDraft[],
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

// Every open starts on Details.
watch(() => props.open, (value) => {
  if (value) activeTab.value = 'details'
})
// A repeat needs a due date (the API 422s otherwise): clearing it resets it.
watch(() => form.due_date, (value) => {
  if (!value) form.recurrence = 'none'
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Save spins until the parent's handler resolves; a handler that resolves
// false (it already toasted) or submitFailure() keeps the dialog open with
// the form intact, and a 422's fields land on the matching inputs (labels and
// recurrence ones land on their own boxes).
const showFieldErrors = (err: unknown) => {
  showApiFieldErrors(err, { labels: 'label_draft' })
  // fields.assignee_ids ["invalid"|"too_many"|"duplicate"] in this field's own words.
  const code = getApiErrorFields(err)?.assignee_ids?.[0]
  if (code) {
    const key = `crm.teamBoard.assigneeError.${code}`
    formRef.value?.setErrors({ assignee_ids: te(key) ? t(key, { max: TEAM_BOARD_MAX_ASSIGNEES }) : t('crm.teamBoard.assigneeError.invalid') })
  }
}
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', showFieldErrors)
const updateAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'update', showFieldErrors)

const onSubmit = guard(async () => {
  const shared = {
    title: form.title.trim(),
    description: form.description,
    priority: form.priority as TeamBoardPriority,
    due_date: form.due_date || null,
    assignee_ids: [...form.assignee_ids],
    labels: [...form.labels],
    checklist: checklistPayload(form.checklist),
    recurrence: (form.due_date ? form.recurrence : 'none') as TeamBoardRecurrence,
  }
  if (props.card) await updateAndClose(shared)
  else await submitAndClose({ ...shared, status: form.status as TeamBoardStatus })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
