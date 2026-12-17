<template>
  <!-- Post-closure notes (Deal Outcome Factors): insights logged after a
  Deal or Lead closed, newest first. Anyone in a sales role may add one; its
  author or a manager may edit or delete it (the API checks). -->
  <UCard data-cy="outcome-notes">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <CardTitle>{{ t('crm.outcome.notes.title') }}</CardTitle>
        <ButtonPrimary
          v-if="canAdd && !composerOpen"
          :label="t('crm.outcome.notes.add')"
          icon="material-symbols:add"
          small
          data-cy="outcome-note-add"
          @click="openComposer()"
        />
      </div>
      <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.outcome.notes.description') }}</p>
    </template>

    <Form v-if="composerOpen" ref="formRef" class="mb-4 flex flex-col gap-3 rounded-lg bg-(--color-light-gray-1) p-3" data-cy="outcome-note-form" @submit.prevent>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <InputDatePicker
          v-model="draft.note_date"
          :label="t('crm.outcome.notes.noteDate')"
          name="note_date"
          rules="required|not_future_date"
          data-cy="outcome-note-date"
        />
      </div>
      <!-- Tags are optional and several may apply: tag what you know now,
      fix it later through Edit. -->
      <fieldset class="flex flex-col gap-1.5">
        <legend class="mb-1.5 text-sm">
          {{ t('crm.outcome.notes.tags') }}
          <span class="text-xs text-(--color-gray)">({{ t('crm.outcome.notes.tagsHint') }})</span>
        </legend>
        <div class="flex flex-wrap gap-1.5" role="group" :aria-label="t('crm.outcome.notes.tags')" data-cy="outcome-note-types">
          <UButton
            v-for="code in OUTCOME_NOTE_TYPES"
            :key="code"
            size="xs"
            color="neutral"
            :variant="draft.note_types.includes(code) ? 'solid' : 'outline'"
            :aria-pressed="draft.note_types.includes(code)"
            class="rounded-full"
            :label="noteTypeLabel(code)"
            :data-cy="`outcome-note-type-${code}`"
            @click="toggleTag(code)"
          />
        </div>
      </fieldset>
      <CrmRichTextEditor
        v-model="draft.content"
        :label="t('crm.outcome.notes.content')"
        :placeholder="t('crm.outcome.notes.contentPlaceholder')"
        name="content"
        rules="required"
        rows="3"
        :max-chars="OUTCOME_MAX_TEXT"
        :mentions="false"
        :hint="false"
        data-cy="outcome-note-content"
      />
      <div class="flex justify-end gap-2">
        <ButtonPrimary :label="t('crm.outcome.notes.cancel')" cancel small @click="closeComposer" />
        <ButtonPrimary
          :label="t('crm.outcome.notes.save')"
          small
          :loading="saving"
          :loading-auto="false"
          data-cy="outcome-note-save"
          @click="onSave"
        />
      </div>
    </Form>

    <div v-if="loading && notes.length === 0" class="flex flex-col gap-2">
      <USkeleton v-for="i in 2" :key="i" class="h-14 w-full rounded-lg" />
    </div>
    <p v-else-if="notes.length === 0 && !composerOpen" class="py-4 text-center text-sm text-(--color-gray)" data-cy="outcome-notes-empty">
      {{ t('crm.outcome.notes.empty') }}
    </p>
    <ul v-else class="flex flex-col divide-y divide-(--color-light-gray-2)">
      <li v-for="note in notes" :key="note.id" class="flex gap-3 py-3 first:pt-0" data-cy="outcome-note">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <UBadge
              v-for="tag in note.note_types"
              :key="tag"
              color="neutral"
              variant="subtle"
              size="sm"
              data-cy="outcome-note-tag"
            >
              {{ noteTypeLabel(tag) }}
            </UBadge>
            <span class="text-xs text-(--color-gray)">
              {{ t('crm.outcome.notes.by', { name: memberName(note.created_by), date: dateFormat(note.note_date) }) }}
            </span>
          </div>
          <CrmRichText :html="note.content" class="mt-1" data-cy="outcome-note-body" />
        </div>
        <UDropdownMenu v-if="canManage(note)" :items="menuFor(note)" :content="{ align: 'end' }">
          <UButton
            icon="material-symbols:more-vert"
            color="neutral"
            variant="ghost"
            size="xs"
            :aria-label="t('crm.outcome.notes.edit')"
            data-cy="outcome-note-menu"
          />
        </UDropdownMenu>
      </li>
    </ul>

    <CrmConfirmDeleteModal
      :open="deleting !== null"
      :title="t('crm.outcome.notes.deleteTitle')"
      :body="t('crm.outcome.notes.deleteBody')"
      :confirm-label="t('crm.outcome.notes.delete')"
      @update:open="(value: boolean) => { if (!value) deleting = null }"
      @confirm="onConfirmDelete"
    />
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  entity: OutcomeEntity
  recordId: number
  canAdd: boolean
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { dateFormat, toDateInputValue } = useFormatter()
const { noteTypeLabel } = useOutcomeLabels()
const { hasRole } = useRole()
const userStore = useUserStore()
const teamMembersStore = useTeamMembersStore()
const store = useOutcomeReviewsStore()

const notes = computed(() => store.notesFor(props.entity, props.recordId))
const memberName = (id: number | null) => (id ? teamMembersStore.nameById(id) : '-')
const canManage = (note: OutcomeNote) => hasRole('Admin', 'Sales Manager') || note.created_by === userStore.id

const loading = ref(false)
onMounted(async () => {
  loading.value = true
  try {
    await store.fetchNotes(props.entity, props.recordId)
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
})

const composerOpen = ref(false)
const editing = ref<OutcomeNote | null>(null)
const draft = ref<OutcomeNoteInput>({ note_date: '', note_types: [], content: '' })
const openComposer = (note?: OutcomeNote) => {
  editing.value = note ?? null
  draft.value = note
    ? { note_date: toDateOnly(note.note_date) ?? '', note_types: [...note.note_types], content: note.content }
    : { note_date: toDateInputValue(new Date()), note_types: [], content: '' }
  composerOpen.value = true
}
const toggleTag = (code: string) => {
  const tags = draft.value.note_types
  draft.value.note_types = tags.includes(code) ? tags.filter(tag => tag !== code) : [...tags, code]
}
const closeComposer = () => {
  composerOpen.value = false
  editing.value = null
}

const menuFor = (note: OutcomeNote) => [[
  { label: t('crm.outcome.notes.edit'), icon: 'material-symbols:edit-outline', onSelect: () => openComposer(note) },
  { label: t('crm.outcome.notes.delete'), icon: 'material-symbols:delete-outline', color: 'error' as const, onSelect: () => { deleting.value = note } },
]]

const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)
const saving = ref(false)
const onSave = async () => {
  if (saving.value || !(await formRef.value?.validate())?.valid) return
  saving.value = true
  const payload = { ...draft.value, content: draft.value.content.trim() }
  try {
    if (editing.value) {
      await store.updateNote(editing.value, payload)
      success(t('crm.outcome.notes.updated'))
    } else {
      await store.addNote(props.entity, props.recordId, payload)
      success(t('crm.outcome.notes.added'))
    }
    closeComposer()
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}

const deleting = ref<OutcomeNote | null>(null)
const onConfirmDelete = async () => {
  const note = deleting.value
  if (!note) return
  try {
    await store.removeNote(note)
    success(t('crm.outcome.notes.deleted'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    deleting.value = null
  }
}
</script>
