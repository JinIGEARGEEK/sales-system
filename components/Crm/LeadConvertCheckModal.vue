<template>
  <!-- Before Convert to Deal: what the new Deal will start with, from the
       saved Lead (the Deal create form reads the saved record, not this
       page's unsaved edits). A gap gets a "Fix" that takes the user to that
       field on this Lead; Continue opens the Deal create form either way,
       where everything can still be changed. -->
  <UModal
    :open="open"
    :title="t('crm.leads.detail.convertCheck.title')"
    :description="t('crm.leads.detail.convertCheck.description', { name: recordName(lead.name) })"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <ul class="flex flex-col gap-2" data-cy="lead-convert-check">
        <li
          v-for="row in rows"
          :key="row.key"
          class="flex items-start gap-2 text-sm"
          :data-cy="`lead-convert-check-${row.key}`"
          :data-state="row.state"
        >
          <UIcon :name="ICONS[row.state]" class="mt-0.5 size-5 shrink-0" :class="ICON_CLASS[row.state]" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="font-medium">{{ row.label }}</span>
            <span class="text-(--color-dark-gray)">: {{ row.text }}</span>
          </span>
          <UButton
            v-if="row.state === 'warning' && row.field && canEdit"
            size="xs"
            variant="link"
            color="primary"
            :label="t('crm.leads.detail.convertCheck.fix')"
            :aria-label="t('crm.leads.detail.convertCheck.fixField', { field: row.label })"
            :data-cy="`lead-convert-fix-${row.key}`"
            @click="emit('fix', row.field)"
          />
        </li>
      </ul>
      <p v-if="dirty" class="mt-4 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800" data-cy="lead-convert-unsaved">
        {{ t('crm.leads.detail.convertCheck.unsaved') }}
      </p>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary :label="t('crm.leads.detail.convertCheck.cancel')" cancel @click="emit('update:open', false)" />
        <ButtonPrimary
          :label="t('crm.leads.detail.convertCheck.continue')"
          icon="material-symbols:arrow-forward"
          data-cy="lead-convert-continue"
          @click="emit('confirm')"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

type CheckState = 'ok' | 'warning' | 'optional'

const props = defineProps<{
  open: boolean
  lead: Lead
  // The page's form has unsaved edits (they won't reach the Deal).
  dirty?: boolean
  // Whether "Fix" can take the user to an editable field.
  canEdit?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'confirm': []
  // The form field to go to (its input `name`).
  'fix': [field: string]
}>()

const { t } = useI18n()
const { recordName } = useRecordName()
const { companyLabelById } = useCompanyName()
const teamMembersStore = useTeamMembersStore()

const ICONS: Record<CheckState, string> = {
  ok: 'material-symbols:check-circle-outline',
  warning: 'material-symbols:warning-outline',
  optional: 'material-symbols:radio-button-unchecked',
}
const ICON_CLASS: Record<CheckState, string> = {
  ok: 'text-green-600',
  warning: 'text-amber-600',
  optional: 'text-(--color-gray)',
}

// What Deal create (pages/crm/deals/create.vue's Lead pre-fill) and
// POST /leads/:id/convert take from the Lead: the Company, a Contact made
// (or reused by email) from the Lead's name/email/phone, the owner, the
// Business Unit, and the source as the Deal's channel.
const rows = computed(() => {
  const lead = props.lead
  const reach = [lead.email, lead.phone].filter(Boolean).join(' · ')
  const businessUnit = lead.business_unit
    ? [lead.business_unit, lead.business_unit_item].filter(Boolean).join(': ')
    : ''
  return [
    lead.company_id
      ? { key: 'company', state: 'ok' as CheckState, label: t('crm.leads.detail.convertCheck.company'), text: companyLabelById(lead.company_id), field: '' }
      : { key: 'company', state: 'warning' as CheckState, label: t('crm.leads.detail.convertCheck.company'), text: t('crm.leads.detail.convertCheck.noCompany'), field: 'company_id' },
    reach
      ? { key: 'contact', state: 'ok' as CheckState, label: t('crm.leads.detail.convertCheck.contact'), text: `${recordName(lead.name)} · ${reach}`, field: '' }
      : { key: 'contact', state: 'warning' as CheckState, label: t('crm.leads.detail.convertCheck.contact'), text: t('crm.leads.detail.convertCheck.noReach'), field: 'email' },
    lead.assigned_to
      ? { key: 'owner', state: 'ok' as CheckState, label: t('crm.leads.detail.convertCheck.owner'), text: teamMembersStore.nameById(lead.assigned_to), field: '' }
      : { key: 'owner', state: 'warning' as CheckState, label: t('crm.leads.detail.convertCheck.owner'), text: t('crm.leads.detail.convertCheck.noOwner'), field: 'assigned_to' },
    businessUnit
      ? { key: 'businessUnit', state: 'ok' as CheckState, label: t('crm.leads.detail.convertCheck.businessUnit'), text: businessUnit, field: '' }
      : { key: 'businessUnit', state: 'optional' as CheckState, label: t('crm.leads.detail.convertCheck.businessUnit'), text: t('crm.leads.detail.convertCheck.noBusinessUnit'), field: '' },
    { key: 'channel', state: (lead.source ? 'ok' : 'optional') as CheckState, label: t('crm.leads.detail.convertCheck.channel'), text: lead.source || t('crm.leads.detail.convertCheck.noSource'), field: '' },
  ]
})
</script>
