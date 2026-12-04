<template>
  <!-- Header badge for a Lead/Contact/Potential Customer's marketing consent
  (PDPA): shows Agreed / Declined / Not asked, and opens a menu to record a
  change. Saves at once through its own endpoint, apart from the page's form,
  so it never touches unsaved edits. Campaign audiences leave out Declined. -->
  <UDropdownMenu :items="items" :content="{ align: 'start' }" :disabled="saving">
    <button
      type="button"
      class="shrink-0 cursor-pointer rounded-md"
      :aria-label="t('crm.components.marketingConsent.changeLabel', { state: stateLabel })"
      data-cy="marketing-consent-trigger"
    >
      <UBadge
        size="sm"
        :color="state.color"
        variant="subtle"
        :icon="saving ? 'material-symbols:progress-activity' : state.icon"
        trailing-icon="material-symbols:expand-more"
        :ui="saving ? { leadingIcon: 'animate-spin' } : undefined"
        data-cy="marketing-consent-badge"
      >
        {{ stateLabel }}
      </UBadge>
    </button>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  entity: 'lead' | 'contact' | 'prospect'
  record: { id: number } & MarketingConsentFields
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { dateFormat } = useFormatter()

// One call per entity: the three stores share createConsentAction, but a
// union of their types can't be called as one.
const updateConsent = (id: number, agreed: boolean) => {
  if (props.entity === 'lead') return useLeadsStore().updateConsent(id, agreed)
  if (props.entity === 'contact') return useContactsStore().updateConsent(id, agreed)
  return useProspectsStore().updateConsent(id, agreed)
}

type ConsentState = 'agreed' | 'declined' | 'unknown'
const current = computed<ConsentState>(() => {
  if (props.record.marketing_consent === true) return 'agreed'
  if (props.record.marketing_consent === false) return 'declined'
  return 'unknown'
})
const STATES: Record<ConsentState, { color: 'success' | 'error' | 'neutral', icon: string }> = {
  agreed: { color: 'success', icon: 'material-symbols:mark-email-read-outline' },
  declined: { color: 'error', icon: 'material-symbols:unsubscribe-outline' },
  unknown: { color: 'neutral', icon: 'material-symbols:help-outline' },
}
const state = computed(() => STATES[current.value])
const stateLabel = computed(() => t(`crm.components.marketingConsent.state.${current.value}`))

const saving = ref(false)
const save = async (agreed: boolean) => {
  if (saving.value || props.record.marketing_consent === agreed) return
  saving.value = true
  try {
    await updateConsent(props.record.id, agreed)
    success(t('crm.components.marketingConsent.saved'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}

const items = computed(() => [
  [{
    type: 'label' as const,
    label: props.record.consent_updated_at
      ? t('crm.components.marketingConsent.recordedOn', { date: dateFormat(props.record.consent_updated_at) })
      : t('crm.components.marketingConsent.menuTitle'),
  }],
  [
    {
      label: t('crm.components.marketingConsent.setAgreed'),
      icon: STATES.agreed.icon,
      disabled: current.value === 'agreed',
      onSelect: () => save(true),
    },
    {
      label: t('crm.components.marketingConsent.setDeclined'),
      icon: STATES.declined.icon,
      disabled: current.value === 'declined',
      onSelect: () => save(false),
    },
  ],
])
</script>
