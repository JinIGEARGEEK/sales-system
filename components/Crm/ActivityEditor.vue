<template>
  <!-- Edits one of the user's own activities in place on the timeline
       (CrmActivityTimeline): its type and note, with @mentions like the
       composer. Only the author gets here: the API 403s anyone else. A
       teammate newly @mentioned is notified; one already mentioned isn't. -->
  <Form
    ref="formRef"
    class="mt-1 rounded-lg p-3 ring-1 ring-(--color-primary)"
    data-cy="activity-editor"
    @submit="save"
    @keydown.enter.meta.prevent="save"
    @keydown.enter.ctrl.prevent="save"
    @keydown.esc.stop="emit('close')"
  >
    <CrmRichTextEditor
      v-model="form.notes"
      name="notes"
      rows="4"
      submit-shortcut
      :placeholder="t('crm.components.activityComposer.placeholder')"
      hint
      data-cy="activity-edit-notes"
    />
    <div class="mt-3 flex flex-wrap items-center gap-2">
      <USelect
        v-model="form.type"
        :items="activityTypeOptions"
        size="sm"
        class="w-36"
        :aria-label="t('crm.components.addActivityModal.type')"
        data-cy="activity-edit-type"
      />
      <ButtonPrimary
        :label="t('crm.components.activityTimeline.save')"
        small
        fit-content
        :disabled="!canSave"
        :loading="saving"
        data-cy="activity-edit-save"
        @click="save"
      />
      <ButtonPrimary :label="t('crm.components.addActivityModal.cancel')" cancel small fit-content data-cy="activity-edit-cancel" @click="emit('close')" />
      <span class="text-xs text-(--color-gray)">{{ t('crm.components.activityComposer.shortcut') }}</span>
    </div>
  </Form>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  activity: Activity
}>()

const emit = defineEmits<{
  close: []
  // After the edit saved.
  saved: [activity: Activity]
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { activityTypeOptions } = useActivityTypeMeta()
const activitiesStore = useActivitiesStore()
const teamMembersStore = useTeamMembersStore()

const form = reactive({ type: props.activity.type, notes: props.activity.notes })
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)
const saving = ref(false)

// A note-only activity can't be emptied (an older one keeps its subject).
const canSave = computed(() => !isRichEmpty(form.notes) || !!props.activity.subject.trim())

const save = async () => {
  if (saving.value || !canSave.value) return
  if (!(await formRef.value?.validate())?.valid) return
  saving.value = true
  try {
    const updated = await activitiesStore.update(props.activity.id, {
      type: form.type,
      subject: props.activity.subject,
      notes: form.notes.trim(),
      mentioned_user_ids: mentionedIdsIn(form.notes, teamMembersStore.items),
    })
    success(t('crm.components.activityTimeline.updated'))
    emit('saved', updated)
    emit('close')
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}
</script>
