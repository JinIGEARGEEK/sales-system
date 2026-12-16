<template>
  <UModal :open="open" :title="card ? t('crm.teamBoard.modal.editTitle') : t('crm.teamBoard.modal.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.title" :label="t('crm.teamBoard.modal.title')" name="title" rules="required" data-cy="team-card-title" />
          <InputTextarea v-model="form.description" :label="t('crm.teamBoard.modal.description')" name="description" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputSelect v-model="form.priority" :options="priorityOptions" :label="t('crm.teamBoard.modal.priority')" name="priority" rules="required" />
            <InputDatePicker v-model="form.due_date" :label="t('crm.teamBoard.modal.dueDate')" name="due_date" />
          </div>
          <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" for-task />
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
        </div>
      </Form>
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
          <ButtonPrimary :label="t('crm.teamBoard.modal.cancel')" cancel data-cy="team-card-cancel" @click="onUpdateOpen(false)" />
          <ButtonPrimary :label="t('crm.teamBoard.modal.save')" :loading="loading" data-cy="team-card-save" @click="onSave" />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  // An existing card switches this into edit mode (prefilled, no lane picker);
  // the parent decides add vs. update on submit, like AddTaskModal's `task`.
  card?: TeamBoardCard | null
  // The lane a new card starts in (the "Add card" of that lane).
  defaultStatus?: TeamBoardStatus
  // Whether the viewer may delete `card` (its creator or a manager).
  canDelete?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: TeamBoardCreatePayload]
  update: [payload: TeamBoardPatchPayload]
  delete: [card: TeamBoardCard]
}>()

const priorityOptions = computed<Select[]>(() => TEAM_BOARD_PRIORITIES.map(value => ({ value, label: t(`crm.teamBoard.priority.${value}`) })))
const laneOptions = computed<Select[]>(() => TEAM_BOARD_STATUSES.map(value => ({ value, label: t(`crm.teamBoard.lanes.${value}`) })))

const emptyForm = () => ({
  title: props.card?.title ?? '',
  description: props.card?.description ?? '',
  priority: (props.card?.priority ?? 'medium') as string,
  due_date: props.card?.due_date ?? '',
  assigned_to: props.card?.assigned_to ? String(props.card.assigned_to) : '',
  status: (props.card?.status ?? props.defaultStatus ?? TEAM_BOARD_DEFAULT_STATUS) as string,
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Save spins until the parent's handler resolves; a handler that resolves
// false (it already toasted) or submitFailure() keeps the dialog open with
// the form intact, and a 422's fields land on the matching inputs.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', showApiFieldErrors)
const updateAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'update', showApiFieldErrors)

const onSubmit = guard(async () => {
  const shared = {
    title: form.title.trim(),
    description: form.description,
    priority: form.priority as TeamBoardPriority,
    due_date: form.due_date || null,
    assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
  }
  if (props.card) await updateAndClose(shared)
  else await submitAndClose({ ...shared, status: form.status as TeamBoardStatus })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
