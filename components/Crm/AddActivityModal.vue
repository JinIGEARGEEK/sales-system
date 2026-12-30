<template>
  <UModal :open="open" :title="t('crm.components.addActivityModal.title')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <CrmRelatedRecordPicker
            v-if="showRelatedPicker"
            v-model:form="form"
            :type-label="t('crm.components.addActivityModal.relatesToType')"
            :type-placeholder="t('crm.components.addActivityModal.relatesToTypePlaceholder')"
            :record-label="t('crm.components.addActivityModal.relatesToRecord')"
            :record-placeholder="t('crm.components.addActivityModal.relatesToRecordPlaceholder')"
            :company-record-placeholder="t('crm.components.addActivityModal.relatesToCompanyPlaceholder')"
          />
          <CrmRichTextEditor v-model="form.notes" :label="t('crm.components.addActivityModal.notes')" :placeholder="t('crm.components.activityComposer.placeholder')" name="notes" rules="required" rows="4" data-cy="activity-notes" />
          <div class="grid grid-cols-2 gap-3">
            <InputSelect v-model="form.type" :options="activityTypeOptions" :label="t('crm.components.addActivityModal.type')" name="type" data-cy="activity-type" />
            <InputDatePicker v-model="form.date" :label="t('crm.components.addActivityModal.date')" name="date" rules="required" />
          </div>
          <template v-if="canCreateFollowUp">
            <UCheckbox v-model="form.follow_up" :label="t('crm.components.addActivityModal.createFollowUp')" data-cy="activity-follow-up-toggle" />
            <div v-if="form.follow_up" class="grid grid-cols-1 gap-3 rounded-md border border-(--color-card-border) p-3" data-cy="activity-follow-up-fields">
              <InputText v-model="form.follow_up_title" :label="t('crm.components.addActivityModal.followUpTitle')" name="follow_up_title" rules="required" />
              <InputDatePicker v-model="form.follow_up_due_date" :label="t('crm.components.addActivityModal.followUpDueDate')" name="follow_up_due_date" rules="required" />
            </div>
          </template>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('crm.components.addActivityModal.cancel')" cancel data-cy="activity-cancel" @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('crm.components.addActivityModal.save')" :loading="loading" data-cy="activity-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TASK_ROLES } from '~/constants/roles'

const { t } = useI18n()
const { activityTypeOptions } = useActivityTypeMeta()
const { today, followUpDueDate, followUpTitleFor, toCreatedAt } = useActivityFormDefaults()
const { hasRole } = useRole()

// Offered to whoever can work Tasks. Every ActivityRelatedType is also a
// TaskRelatedType (the two are the same union in interfaces/crm.d.ts), so
// the follow-up can always attach to the activity's own record.
const canCreateFollowUp = computed(() => hasRole(...TASK_ROLES))

const props = defineProps<{
  open: boolean
  // When true, shows a "Relates to" type + record picker and includes
  // related_type/related_id in the emitted payload (used only by the
  // all-activities page (/crm/activities), which has no single record
  // already in context) mirrors AddTaskModal's own showRelatedPicker. (The
  // detail pages log inline with CrmActivityComposer instead.)
  showRelatedPicker?: boolean
  // Prefills the Relates-to picker (still changeable); Quick Add passes
  // the record the user is looking at or acting on (useQuickAdd).
  defaultRelatedType?: ActivityRelatedType | null
  defaultRelatedId?: number | null
  // The type to start on, e.g. a call after the Deal header's call button.
  defaultType?: ActivityType | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [activity: ActivityFormSubmit]
}>()

const emptyForm = () => ({
  // Optional: a plain note unless the user picks call/email/meeting.
  type: props.defaultType ?? 'note' as ActivityType,
  notes: '',
  // Defaults to today; logging with today's date is the common case,
  // backdating is just picking an earlier date here.
  date: today(),
  related_type: (props.defaultRelatedType ?? '') as ActivityRelatedType | '',
  related_id: props.defaultRelatedId ? String(props.defaultRelatedId) : '',
  follow_up: false,
  follow_up_title: followUpTitleFor(''),
  follow_up_due_date: followUpDueDate(),
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

// The follow-up title tracks the note ("Follow up: <first line>") until
// the user types their own title.
watch(() => form.notes, (notes, previous) => {
  if (form.follow_up_title === followUpTitleFor(previous ?? '')) form.follow_up_title = followUpTitleFor(notes)
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Awaits the caller's save: Save spins until it lands, the guard turns away
// a second click, and the dialog stays open (form intact) if the handler
// resolves `false`/submitFailure() or throws. The API validates the date as
// `created_at` (not in the future), shown on this form's Date input.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', (err: unknown) => showApiFieldErrors(err, { created_at: 'date' }))
// @mentions are read from the note text at save time (useMentions): a
// mention typed and then deleted notifies nobody.
const teamMembersStore = useTeamMembersStore()
const onSubmit = guard(async () => {
  await submitAndClose({
    type: form.type,
    notes: form.notes.trim(),
    mentioned_user_ids: mentionedIdsIn(form.notes, teamMembersStore.items),
    created_at: toCreatedAt(form.date),
    ...(props.showRelatedPicker
      ? { related_type: form.related_type as ActivityRelatedType, related_id: Number(form.related_id) }
      : {}),
    ...(canCreateFollowUp.value && form.follow_up
      ? { followUp: { title: form.follow_up_title.trim(), due_date: new Date(form.follow_up_due_date) } }
      : {}),
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
