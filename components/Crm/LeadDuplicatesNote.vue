<template>
  <!-- "Possible duplicate": other Leads and Contacts with this Lead's email or
       phone (GET /leads/:id/duplicates). Duplicates are only stopped on
       create (409), so one typed in later or arriving by import shows here.
       Read again when the saved email/phone change; dismissed for this visit
       with ✕. Says nothing while the lookup fails (an API without it yet). -->
  <UAlert
    v-if="visible"
    color="warning"
    variant="subtle"
    icon="material-symbols:content-copy-outline"
    class="mb-4"
    :ui="DUPLICATE_ALERT_UI"
    :title="t('crm.leads.detail.duplicates.title', { count: total }, total)"
    close
    data-cy="lead-duplicates"
    @update:open="dismissed = true"
  >
    <template #description>
      <ul class="mt-1 flex flex-col gap-1">
        <li v-for="row in rows" :key="`${row.kind}-${row.id}`" class="flex flex-wrap items-center gap-x-2">
          <NuxtLink :to="row.to" class="font-medium text-(--color-primary) underline underline-offset-2 hover:no-underline" :data-cy="`lead-duplicate-${row.kind}-${row.id}`">{{ recordName(row.name) }}</NuxtLink>
          <span class="text-xs text-(--color-dark-gray)">{{ row.detail }}</span>
        </li>
      </ul>
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  leadId: number
  // The saved values: a change re-reads the matches.
  email: string
  phone: string
  // A Contact at the Lead's own Company is this person (converting a
  // Potential Customer creates it with the Lead), not a duplicate. The API
  // leaves those out too; this also covers an API from before that fix.
  companyId?: number | null
}>()

// Amber title on a white-ish amber tint, not Nuxt UI's subtle warning (amber
// text on a grey wash, hard to read): dark text, the colour in the icon and edge.
const DUPLICATE_ALERT_UI = {
  root: 'bg-amber-50 ring-1 ring-inset ring-amber-300 text-amber-900',
  icon: 'text-amber-600',
  title: 'text-amber-900',
  description: 'text-(--color-dark-gray)',
  close: 'text-amber-700',
}

const { t } = useI18n()
const { recordName } = useRecordName()
const leadsStore = useLeadsStore()

const matches = ref<LeadDuplicates | null>(null)
const dismissed = ref(false)

const load = async () => {
  if (!props.email.trim() && !props.phone.trim()) {
    matches.value = null
    return
  }
  try {
    matches.value = await leadsStore.fetchDuplicates(props.leadId)
  } catch {
    matches.value = null
  }
}
watch(() => [props.leadId, props.email, props.phone], () => {
  dismissed.value = false
  load()
}, { immediate: true })

const matchedOn = (matched: Array<'email' | 'phone'>) => matched.map(field => t(`crm.leads.detail.duplicates.on.${field}`)).join(', ')

const rows = computed(() => [
  ...(matches.value?.leads ?? []).map(lead => ({
    kind: 'lead',
    id: lead.id,
    name: lead.name,
    to: `/crm/leads/${lead.id}`,
    detail: t('crm.leads.detail.duplicates.leadDetail', { status: lead.status, on: matchedOn(lead.matched) }),
  })),
  ...(matches.value?.contacts ?? []).filter(contact => !props.companyId || contact.company_id !== props.companyId).map(contact => ({
    kind: 'contact',
    id: contact.id,
    name: contact.name,
    to: `/crm/contacts/${contact.id}`,
    detail: t('crm.leads.detail.duplicates.contactDetail', { on: matchedOn(contact.matched) }),
  })),
])
const total = computed(() => rows.value.length)
const visible = computed(() => !dismissed.value && total.value > 0)
</script>
