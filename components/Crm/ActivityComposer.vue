<template>
  <!-- Inline "write a note" box above a record's activity timeline (like a
       comment box): type and save, no dialog. The type, date and follow-up
       task appear once the box is focused; the type is optional ('note'). -->
  <Form
    :id="composerId"
    ref="formRef"
    class="mb-4 rounded-lg ring-1 transition-shadow"
    :class="expanded ? 'p-3 ring-(--color-primary) shadow-sm' : 'ring-(--color-card-border)'"
    data-cy="activity-composer"
    @submit="save"
    @focusin="expanded = true"
    @keydown.enter.meta.prevent="save"
    @keydown.enter.ctrl.prevent="save"
    @keydown.esc="onEscape"
  >
    <CrmRichTextEditor
      ref="editorRef"
      v-model="form.notes"
      name="notes"
      :rows="expanded ? '3' : '1'"
      :compact="!expanded"
      submit-shortcut
      :placeholder="t('crm.components.activityComposer.placeholder')"
      :hint="expanded"
      data-cy="activity-notes"
    />

    <div v-if="expanded" class="mt-3 flex flex-col gap-3" data-cy="activity-composer-options">
      <div class="flex flex-wrap items-center gap-2">
        <USelect
          v-model="form.type"
          :items="activityTypeOptions"
          size="sm"
          class="w-36"
          :aria-label="t('crm.components.addActivityModal.type')"
          data-cy="activity-type"
        />
        <div class="w-40">
          <InputDatePicker v-model="form.date" name="date" :aria-label="t('crm.components.addActivityModal.date')" data-cy="activity-date" />
        </div>
        <UCheckbox
          v-if="canCreateFollowUp"
          v-model="form.follow_up"
          :label="t('crm.components.addActivityModal.createFollowUp')"
          data-cy="activity-follow-up-toggle"
        />
      </div>
      <div v-if="canCreateFollowUp && form.follow_up" class="grid grid-cols-1 gap-3 rounded-md border border-(--color-card-border) p-3 sm:grid-cols-2" data-cy="activity-follow-up-fields">
        <InputText v-model="form.follow_up_title" :label="t('crm.components.addActivityModal.followUpTitle')" name="follow_up_title" rules="required" />
        <InputDatePicker v-model="form.follow_up_due_date" :label="t('crm.components.addActivityModal.followUpDueDate')" name="follow_up_due_date" rules="required" />
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <ButtonPrimary
          :label="t('crm.components.activityComposer.save')"
          small
          fit-content
          :disabled="!form.notes.trim()"
          :loading="saving"
          data-cy="activity-save"
          @click="save"
        />
        <ButtonPrimary :label="t('crm.components.addActivityModal.cancel')" cancel small fit-content data-cy="activity-cancel" @click="reset" />
        <span class="text-xs text-(--color-gray)">{{ t('crm.components.activityComposer.shortcut') }}</span>
      </div>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TASK_ROLES } from '~/constants/roles'

const props = defineProps<{
  relatedType: ActivityRelatedType
  relatedId: number
  // The success toast, e.g. "Activity logged".
  successMessage: string
}>()

const emit = defineEmits<{
  // After the activity saved (the Lead page reloads its score).
  saved: []
}>()

const { t } = useI18n()
const { activityTypeOptions } = useActivityTypeMeta()
const { hasRole } = useRole()
const { logActivity } = useLogActivity()
const { today, followUpDueDate, followUpTitleFor, toCreatedAt } = useActivityFormDefaults()
const teamMembersStore = useTeamMembersStore()

const canCreateFollowUp = computed(() => hasRole(...TASK_ROLES))

const emptyForm = () => ({
  type: 'note' as ActivityType,
  notes: '',
  date: today(),
  follow_up: false,
  follow_up_title: followUpTitleFor(''),
  follow_up_due_date: followUpDueDate(),
})
const form = reactive(emptyForm())
const formRef = ref<{ validate: () => Promise<{ valid: boolean }>, resetForm: () => void } | null>(null)
const editorRef = ref<{ focus: () => void } | null>(null)
const expanded = ref(false)
const saving = ref(false)

// The follow-up title tracks the note until the user types their own.
watch(() => form.notes, (notes, previous) => {
  if (form.follow_up_title === followUpTitleFor(previous ?? '')) form.follow_up_title = followUpTitleFor(notes)
})

const reset = () => {
  Object.assign(form, emptyForm())
  formRef.value?.resetForm()
  expanded.value = false
  ;(document.activeElement as HTMLElement | null)?.blur()
}

// Opens the box with a type picked (the Lead page's "Log this call?" after a
// call/email/LINE button) and puts the cursor in the note. A draft already
// typed is kept; only the type changes.
const composerId = useId()
const start = (type: ActivityType) => {
  form.type = type
  expanded.value = true
  nextTick(() => {
    const box = composerId ? document.getElementById(composerId) : null
    box?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    editorRef.value?.focus()
  })
}
defineExpose({ start })

// Esc folds an empty box; a draft stays (Cancel clears it).
const onEscape = () => {
  if (!form.notes.trim() && !form.follow_up) reset()
}

const save = async () => {
  if (saving.value || !form.notes.trim()) return
  if (!(await formRef.value?.validate())?.valid) return
  saving.value = true
  try {
    const result = await logActivity(props.relatedType, props.relatedId, {
      type: form.type,
      notes: form.notes.trim(),
      mentioned_user_ids: mentionedIdsIn(form.notes, teamMembersStore.items),
      created_at: toCreatedAt(form.date),
      ...(canCreateFollowUp.value && form.follow_up
        ? { followUp: { title: form.follow_up_title.trim(), due_date: new Date(form.follow_up_due_date) } }
        : {}),
    }, props.successMessage)
    // A failed save keeps the draft (logActivity toasted why).
    if (result === true) {
      reset()
      emit('saved')
    }
  } finally {
    saving.value = false
  }
}
</script>
