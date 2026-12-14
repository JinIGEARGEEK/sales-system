<template>
  <!-- The Outcome tab on a Deal or Lead (Deal Outcome Factors): the review
  for the record's current outcome, read as a summary (CrmOutcomeReviewSummary)
  with Edit for its owner or a manager, earlier reviews from before a
  reopen, and post-closure notes. -->
  <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" data-cy="outcome-tab">
    <UCard>
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <CardTitle>{{ t('crm.outcome.detail.reviewTitle') }}</CardTitle>
            <UBadge v-if="result" :color="resultColor" variant="subtle" size="sm" data-cy="outcome-result-badge">{{ resultLabel(result) }}</UBadge>
          </div>
          <div class="flex items-center gap-3">
            <span v-if="current" class="text-xs text-(--color-gray)" data-cy="outcome-reviewed-by">
              {{ t('crm.outcome.detail.reviewedBy', { name: memberName(current.reviewed_by), date: dateFormat(current.created_at) }) }}
            </span>
            <UButton
              v-if="current && canEdit && !editing"
              icon="material-symbols:edit-outline"
              color="neutral"
              variant="outline"
              size="sm"
              :label="t('crm.outcome.detail.edit')"
              data-cy="outcome-edit"
              @click="startEdit"
            />
          </div>
        </div>
      </template>

      <div v-if="loading && !loaded" class="flex flex-col gap-3">
        <USkeleton v-for="i in 3" :key="i" class="h-10 w-full rounded-lg" />
      </div>

      <div v-else-if="!result" data-cy="outcome-open-state">
        <TableEmpty
          icon="material-symbols:flag-outline"
          :title="t(`crm.outcome.detail.openTitle.${entity}`)"
          :description="t(`crm.outcome.detail.openBody.${entity}`)"
        />
      </div>

      <div v-else-if="!current && !creating" data-cy="outcome-missing-state">
        <TableEmpty
          icon="material-symbols:rate-review-outline"
          :title="t('crm.outcome.detail.missingTitle')"
          :description="t('crm.outcome.detail.missingBody')"
          :action-label="canEdit ? t('crm.outcome.detail.addReview') : undefined"
          @action="startCreate"
        />
      </div>

      <div v-else-if="current && !editing">
        <CrmOutcomeReviewSummary :review="current" :can-edit="canEdit" @edit="startEdit" />
        <p v-if="current.updated_by && current.updated_at !== current.created_at" class="mt-3 text-xs text-(--color-gray)" data-cy="outcome-edited-by">
          {{ t('crm.outcome.detail.editedBy', { name: memberName(current.updated_by), date: dateFormat(current.updated_at) }) }}
        </p>
      </div>

      <Form v-else-if="result" ref="formRef" data-cy="outcome-review-form" @submit.prevent>
        <CrmOutcomeReviewFields v-model="form" :result="result" />
        <div class="mt-4 flex items-center justify-end gap-3">
          <ButtonPrimary :label="t('crm.outcome.notes.cancel')" cancel data-cy="outcome-cancel" @click="cancelEdit" />
          <ButtonPrimary
            :label="t('crm.outcome.detail.save')"
            :loading="saving"
            :loading-auto="false"
            :disabled="!!current && !creating && !dirty"
            data-cy="outcome-save"
            @click="onSave"
          />
        </div>
      </Form>

      <div v-if="earlier.length > 0" class="mt-6 border-t border-(--color-light-gray-2) pt-4" data-cy="outcome-history">
        <p class="mb-2 text-sm font-medium">{{ t('crm.outcome.detail.history') }}</p>
        <ul class="flex flex-col gap-2">
          <li v-for="review in earlier" :key="review.id" class="rounded-lg bg-(--color-light-gray-1) px-3 py-2 text-sm">
            <p class="text-xs text-(--color-gray)">
              {{ t('crm.outcome.detail.historyItem', { result: resultLabel(review.result), date: dateFormat(review.decision_date) }) }}
            </p>
            <p class="font-medium">{{ reasonLabel(review.result, review.primary_reason) }}</p>
            <p class="whitespace-pre-line text-(--color-dark-gray)">{{ review.summary }}</p>
          </li>
        </ul>
      </div>
    </UCard>

    <CrmOutcomeNotesCard :entity="entity" :record-id="recordId" :can-add="canAddNotes" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

const props = defineProps<{
  entity: OutcomeEntity
  recordId: number
  // The record's current outcome (null while open / not yet decided).
  result: OutcomeResult | null
  // The record's owner: its owner (or an unassigned record's anyone in a
  // sales role) and managers may edit, as the API's CanWrite.
  assignedTo: number | null | undefined
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { dateFormat, toDateInputValue } = useFormatter()
const { reasonLabel, resultLabel } = useOutcomeLabels()
const { hasRole } = useRole()
const userStore = useUserStore()
const teamMembersStore = useTeamMembersStore()
const store = useOutcomeReviewsStore()

const canAddNotes = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const canEdit = computed(() => hasRole('Admin', 'Sales Manager')
  || (canAddNotes.value && (props.assignedTo == null || props.assignedTo === userStore.id)))

const memberName = (id: number | null) => (id ? teamMembersStore.nameById(id) : '-')
const resultColor = computed(() => (props.result === 'won' || props.result === 'qualified' ? 'success' : 'error'))

const reviews = computed(() => store.reviewsFor(props.entity, props.recordId))
const loaded = computed(() => store.reviewsLoaded(props.entity, props.recordId))
// The newest review of the current outcome; older ones (before a reopen,
// or of another outcome) are history.
const current = computed(() => (props.result ? reviews.value.find(r => r.result === props.result) ?? null : null))
const earlier = computed(() => reviews.value.filter(r => r.id !== current.value?.id))

const loading = ref(false)
const load = async () => {
  loading.value = true
  try {
    await store.fetchReviews(props.entity, props.recordId)
  } catch (err) {
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  load()
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})
// A stage move elsewhere on the page (the stepper) may have just added one.
watch(() => props.result, () => { load() })

const blank = () => emptyOutcomeReview(toDateInputValue(new Date()))
const form = ref<OutcomeReviewInput>(blank())
const saved = ref('')
const snapshot = (value: OutcomeReviewInput) => JSON.stringify(props.result ? outcomeReviewPayload(value, props.result) : value)
const dirty = computed(() => snapshot(form.value) !== saved.value)
const creating = ref(false)
// Editing the current review (the tab opens on its summary).
const editing = ref(false)

const hydrate = (review: OutcomeReview | null) => {
  form.value = review ? outcomeReviewInputOf(review) : blank()
  saved.value = snapshot(form.value)
}
// Follow the saved review while it isn't being edited.
watch(current, (review) => {
  if (creating.value || editing.value) return
  hydrate(review)
}, { immediate: true })

const startCreate = () => {
  form.value = blank()
  saved.value = ''
  creating.value = true
}
const startEdit = () => {
  hydrate(current.value)
  editing.value = true
}
const cancelEdit = () => {
  creating.value = false
  editing.value = false
  hydrate(current.value)
}

const formRef = ref<{ validate: () => Promise<{ valid: boolean }>, setErrors?: (errors: Record<string, string>) => void } | null>(null)
const saving = ref(false)
const showApiFieldErrors = useApiFieldErrors()
const onSave = async () => {
  if (!props.result || saving.value) return
  if (!(await formRef.value?.validate())?.valid) return
  saving.value = true
  const payload = outcomeReviewPayload(form.value, props.result)
  try {
    if (current.value && !creating.value) {
      await store.updateReview(current.value, payload)
      success(t('crm.outcome.detail.saved'))
    } else {
      await store.createReview(props.entity, props.recordId, props.result, payload)
      creating.value = false
      success(t('crm.outcome.detail.created'))
    }
    editing.value = false
    hydrate(current.value)
  } catch (err) {
    if (!(formRef.value?.setErrors && showApiFieldErrors(err, formRef.value.setErrors, payload as unknown as Record<string, unknown>))) notifyApiError(err)
  } finally {
    saving.value = false
  }
}
</script>
