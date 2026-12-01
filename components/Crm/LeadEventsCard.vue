<template>
  <!-- Signals recorded against a Lead (email opens, pricing-page visits, demo
  requests, …) that event-based scoring criteria count. Logged here by hand,
  or sent by a website/marketing tool through the Open API (POST
  /open/leads/:id/events, shown with an "API" badge). -->
  <UCard data-cy="lead-events-card">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <CardTitle>{{ t('crm.leads.detail.eventsTitle') }}</CardTitle>
        <ButtonPrimary
          v-if="canManage"
          :label="t('crm.leads.detail.logEvent')"
          icon="material-symbols:add"
          small
          data-cy="lead-log-event"
          @click="modalOpen = true"
        />
      </div>
    </template>
    <p class="mb-3 text-xs text-(--color-gray)">{{ t('crm.leads.detail.eventsHelp') }}</p>
    <div v-if="loading" class="py-4 text-center text-sm text-(--color-gray)">{{ t('global.loading') }}</div>
    <p v-else-if="events.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('crm.leads.detail.eventsEmpty') }}</p>
    <ul v-else class="flex flex-col divide-y divide-(--color-light-gray-2)">
      <li v-for="event in events" :key="event.id" class="flex items-start gap-3 py-2" :data-cy="`lead-event-${event.id}`">
        <UIcon
          :name="LEAD_EVENT_TYPES[event.type]?.icon ?? 'material-symbols:bolt-outline'"
          class="mt-0.5 size-5 shrink-0"
          :class="LEAD_EVENT_TYPES[event.type]?.negative ? 'text-(--color-error)' : 'text-(--color-primary)'"
          aria-hidden="true"
        />
        <div class="min-w-0 flex-1">
          <p class="flex flex-wrap items-center gap-1.5 text-sm">
            {{ eventLabel(event.type) }}
            <UBadge v-if="LEAD_EVENT_TYPES[event.type]" size="sm" variant="subtle" :color="LEAD_EVENT_TYPES[event.type].track === 'sales' ? 'success' : 'info'">
              {{ t(`leadScoring.tracks.${LEAD_EVENT_TYPES[event.type].track}`) }}
            </UBadge>
            <UBadge v-if="event.source === 'api'" size="sm" variant="outline" color="neutral">API</UBadge>
          </p>
          <p class="text-xs text-(--color-gray)">{{ dateTimeFormat(event.occurred_at) }}<template v-if="event.note"> · {{ event.note }}</template></p>
        </div>
        <UButton
          v-if="canManage"
          icon="material-symbols:delete-outline"
          variant="ghost"
          color="neutral"
          size="xs"
          :aria-label="t('crm.leads.detail.deleteEvent')"
          @click="requestDelete(event)"
        />
      </li>
    </ul>
  </UCard>

  <UModal v-model:open="modalOpen" :title="t('crm.leads.detail.logEventTitle')" :description="t('crm.leads.detail.logEventDescription')">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputSelect v-model="form.type" :label="t('crm.leads.detail.eventType')" name="type" :options="typeOptions" rules="required" data-cy="lead-event-type" />
          <InputDatePicker v-model="form.date" :label="t('crm.leads.detail.eventDate')" name="date" rules="required" />
          <InputText v-model="form.note" :label="t('crm.leads.detail.eventNote')" :placeholder="t('crm.leads.detail.eventNotePlaceholder')" name="note" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('crm.leads.create.cancel')" cancel @click="modalOpen = false" />
        <ButtonPrimary :label="t('crm.leads.detail.logEvent')" :loading="saving" data-cy="lead-event-save" @click="onSave" />
      </div>
    </template>
  </UModal>

  <CrmConfirmDeleteModal
    v-model:open="deleteOpen"
    :title="t('crm.leads.detail.deleteEvent')"
    :body="t('crm.leads.detail.deleteEventConfirm')"
    @confirm="confirmDelete"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  leadId: number
  canManage: boolean
}>()

const emit = defineEmits<{
  // An event was logged or deleted: the Lead was rescored server-side.
  changed: []
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const { dateTimeFormat, toDateInputValue } = useFormatter()
const { eventLabel } = useLeadScoringLabels()
const leadEventsStore = useLeadEventsStore()

const events = computed(() => leadEventsStore.forLead(props.leadId))
const loading = ref(false)

const load = () => {
  loading.value = true
  leadEventsStore.fetchForLead(props.leadId)
    .catch(err => error(getApiErrorMessage(err, t('global.genericError'))))
    .finally(() => { loading.value = false })
}
watch(() => props.leadId, load, { immediate: true })

// Grouped by track in the picker: marketing signals first, then sales,
// then the negative ones.
const typeOptions = computed<Select[]>(() => [...LEAD_EVENT_TYPE_KEYS]
  .sort((a, b) => Number(!!LEAD_EVENT_TYPES[a].negative) - Number(!!LEAD_EVENT_TYPES[b].negative)
    || (LEAD_EVENT_TYPES[a].track === 'marketing' ? 0 : 1) - (LEAD_EVENT_TYPES[b].track === 'marketing' ? 0 : 1))
  .map(type => ({
    label: `${eventLabel(type)} · ${t(`leadScoring.tracks.${LEAD_EVENT_TYPES[type].track}`)}`,
    value: type,
  })))

const modalOpen = ref(false)
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)
const emptyForm = () => ({ type: '' as LeadEventType | '', date: toDateInputValue(new Date()), note: '' })
const form = reactive(emptyForm())
watch(modalOpen, (isOpen) => { if (isOpen) Object.assign(form, emptyForm()) })

// Today's events are stamped now; an earlier day's at local noon (the API
// rejects a time in the future).
const occurredAt = (date: string) => {
  if (date === toDateInputValue(new Date())) return new Date().toISOString()
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12).toISOString()
}

const { loading: saving, guard } = useSubmitGuard()
const onSubmit = guard(async () => {
  if (!form.type) return
  try {
    await leadEventsStore.add(props.leadId, { type: form.type, occurred_at: occurredAt(form.date), note: form.note })
    success(t('crm.leads.detail.logEventSuccess'))
    modalOpen.value = false
    emit('changed')
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
})
const onSave = async () => {
  const result = await formRef.value?.validate()
  if (result?.valid) onSubmit()
}

const { open: deleteOpen, target, requestDelete, closeDelete } = useDeleteConfirm<LeadEvent>()
const confirmDelete = async () => {
  if (target.value) {
    try {
      await leadEventsStore.remove(props.leadId, target.value.id)
      success(t('crm.leads.detail.deleteEventSuccess'))
      emit('changed')
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}
</script>
