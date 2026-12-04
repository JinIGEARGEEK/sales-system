<template>
  <!-- A status badge that is also a select: colour-coded like the plain
  badge (leadStatusColor), saved on pick through PATCH /leads/:id/status,
  which touches only status, never the rest of the record. -->
  <USelect
    :model-value="lead.status"
    :items="items"
    :color="leadStatusColor(lead.status)"
    variant="soft"
    :ui="{ base: STATUS_TINT[leadStatusColor(lead.status)] }"
    size="xs"
    class="w-full max-w-36"
    :loading="saving"
    :disabled="saving"
    :aria-label="t('crm.leads.index.changeStatus', { name: lead.name })"
    :data-cy="`lead-status-select-${lead.id}`"
    @update:model-value="onChange"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  lead: Lead
}>()

const emit = defineEmits<{
  updated: [lead: Lead]
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const { leadStatusColor } = useLeadStatusColor()
const leadsStore = useLeadsStore()
const leadStagesStore = useLeadStagesStore()

// The active statuses, plus the Lead's own if an Admin has since
// deactivated it (so the select still shows what it is).
const items = computed<Select[]>(() => leadStagesStore.activeOptions.some(o => o.value === props.lead.status)
  ? leadStagesStore.activeOptions
  : [...leadStagesStore.activeOptions, { label: props.lead.status, value: props.lead.status }])

// USelect's `color` only tints its focus ring, so the closed select gets the
// same tint as a `subtle` UBadge of that colour (Nuxt UI's own badge classes)
// to read like the status badge. Static strings so Tailwind generates them.
const STATUS_TINT: Record<BadgeColor, string> = {
  neutral: 'bg-elevated text-default ring ring-inset ring-accented',
  info: 'bg-info/10 text-info ring ring-inset ring-info/25',
  purple: 'bg-purple/10 text-purple ring ring-inset ring-purple/25',
  success: 'bg-success/10 text-success ring ring-inset ring-success/25',
  warning: 'bg-warning/10 text-warning ring ring-inset ring-warning/25',
  error: 'bg-error/10 text-error ring ring-inset ring-error/25',
}

const saving = ref(false)

const onChange = async (value: string | number) => {
  const status = String(value)
  if (status === props.lead.status || saving.value) return
  saving.value = true
  try {
    const updated = await leadsStore.updateStatus(props.lead.id, status)
    success(t('crm.leads.index.statusUpdated', { name: props.lead.name, status }))
    emit('updated', updated)
  } catch (err) {
    // The API's own reason (e.g. the 403 for a Sales Rep changing another
    // rep's Lead) rather than a generic failure.
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
