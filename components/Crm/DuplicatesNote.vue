<template>
  <!-- "Possible duplicate": other Leads, Contacts and Potential Customers with
       this record's email or phone (GET /<entity>/:id/duplicates). The API
       leaves out this person's own linked records (a Lead's Contact, the
       Potential Customer it came from) and pairs marked "Not a duplicate".
       Duplicates are only stopped on create (409), so one typed in later or
       arriving by import shows here. Each row can be marked "Not a duplicate"
       (remembered, both ways) and, for a manager, a record of the same kind
       merged into this one. Read again when the saved email/phone change;
       ✕ hides it for this visit. Says nothing while the lookup fails. -->
  <UAlert
    v-if="visible"
    color="warning"
    variant="subtle"
    icon="material-symbols:content-copy-outline"
    class="mb-4"
    :ui="DUPLICATE_ALERT_UI"
    :title="t('crm.components.duplicates.title', { count: total }, total)"
    close
    data-cy="record-duplicates"
    @update:open="dismissed = true"
  >
    <template #description>
      <ul class="mt-1 flex flex-col gap-1.5">
        <li v-for="row in rows" :key="`${row.kind}-${row.id}`" class="flex flex-wrap items-center gap-x-2 gap-y-1" :data-cy="`duplicate-row-${row.kind}-${row.id}`">
          <NuxtLink :to="row.to" class="font-medium text-(--color-primary) underline underline-offset-2 hover:no-underline" :data-cy="`duplicate-${row.kind}-${row.id}`">{{ recordName(row.name) }}</NuxtLink>
          <span class="text-xs text-(--color-dark-gray)">{{ row.detail }}</span>
          <span class="ms-auto flex items-center gap-1">
            <UTooltip v-if="row.mergeable === 'converted'" :text="t('crm.components.duplicates.convertedHint')">
              <UButton size="xs" color="neutral" variant="outline" :label="t('crm.components.duplicates.merge')" disabled :data-cy="`duplicate-merge-${row.kind}-${row.id}`" />
            </UTooltip>
            <UButton
              v-else-if="row.mergeable"
              size="xs"
              color="neutral"
              variant="outline"
              icon="material-symbols:merge"
              :label="t('crm.components.duplicates.merge')"
              :aria-label="t('crm.components.duplicates.mergeLabel', { name: recordName(row.name) })"
              :data-cy="`duplicate-merge-${row.kind}-${row.id}`"
              @click="openMerge(row.id)"
            />
            <UButton
              v-if="canEdit"
              size="xs"
              color="neutral"
              variant="ghost"
              :label="t('crm.components.duplicates.notDuplicate')"
              :aria-label="t('crm.components.duplicates.notDuplicateLabel', { name: recordName(row.name) })"
              :loading="dismissing === `${row.kind}-${row.id}`"
              :data-cy="`duplicate-dismiss-${row.kind}-${row.id}`"
              @click="onDismiss(row)"
            />
          </span>
        </li>
      </ul>
    </template>
  </UAlert>
  <CrmMergeDuplicatesModal
    v-if="mergeEntity && target"
    v-model:open="mergeOpen"
    :entity="mergeEntity"
    :target="target"
    :initial-source-ids="mergeSourceIds"
    @merged="onMerged"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'
import type { MergeEntity, MergeRecord } from '~/composables/utils/useMergeDuplicates'

const props = defineProps<{
  entity: DuplicateKind
  recordId: number
  // The saved values: a change re-reads the matches.
  email: string
  phone: string
  // A Contact at this record's own Company, or its linked Contact, is this
  // person (converting a Potential Customer creates that Contact with the
  // Lead), not a duplicate. The API leaves those out too; this also covers
  // an API from before that.
  companyId?: number | null
  linkedContactId?: number | null
  // The record as the merge dialog's survivor ("this one").
  target?: MergeRecord | null
  // Can edit this record: may mark rows "Not a duplicate".
  canEdit?: boolean
}>()

const emit = defineEmits<{ merged: [] }>()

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
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { recordName } = useRecordName()
const { hasRole } = useRole()
const leadsStore = useLeadsStore()
const contactsStore = useContactsStore()
const prospectsStore = useProspectsStore()
const store = computed(() => ({ lead: leadsStore, contact: contactsStore, prospect: prospectsStore })[props.entity])

const matches = ref<RecordDuplicates | null>(null)
const dismissed = ref(false)

const load = async () => {
  if (!props.email.trim() && !props.phone.trim()) {
    matches.value = null
    return
  }
  try {
    matches.value = await store.value.fetchDuplicates(props.recordId)
  } catch {
    matches.value = null
  }
}
watch(() => [props.entity, props.recordId, props.email, props.phone], () => {
  dismissed.value = false
  load()
}, { immediate: true })

const matchedOn = (matched: Array<'email' | 'phone'>) => matched.map(field => t(`crm.components.duplicates.on.${field}`)).join(', ')

// Merging runs on the API for Leads and Contacts (POST /<entity>/:id/merge,
// Admin/Sales Manager), a record of the same kind into this one.
const MERGEABLE: Partial<Record<DuplicateKind, MergeEntity>> = { lead: 'lead', contact: 'contact' }
const mergeEntity = computed(() => MERGEABLE[props.entity])
const canMerge = computed(() => Boolean(mergeEntity.value) && Boolean(props.target) && hasRole(...MANAGER_ROLES))

interface DuplicateRow {
  kind: DuplicateKind
  id: number
  name: string
  to: string
  detail: string
  // true, false, or 'converted' (a Lead that became a Deal can't be merged away).
  mergeable: boolean | 'converted'
}

const sameKind = (kind: DuplicateKind) => canMerge.value && kind === props.entity

const rows = computed<DuplicateRow[]>(() => [
  ...(matches.value?.leads ?? []).map(lead => ({
    kind: 'lead' as const,
    id: lead.id,
    name: lead.name,
    to: `/crm/leads/${lead.id}`,
    detail: t('crm.components.duplicates.leadDetail', { status: lead.status, on: matchedOn(lead.matched) }),
    mergeable: sameKind('lead') ? (lead.converted_deal_id ? 'converted' as const : true) : false,
  })),
  ...(matches.value?.contacts ?? [])
    .filter(contact => props.entity === 'contact' || (
      contact.id !== props.linkedContactId && (!props.companyId || contact.company_id !== props.companyId)
    ))
    .map(contact => ({
      kind: 'contact' as const,
      id: contact.id,
      name: contact.name,
      to: `/crm/contacts/${contact.id}`,
      detail: t('crm.components.duplicates.contactDetail', { on: matchedOn(contact.matched) }),
      mergeable: sameKind('contact'),
    })),
  ...(matches.value?.prospects ?? []).map(prospect => ({
    kind: 'prospect' as const,
    id: prospect.id,
    name: prospect.name,
    to: `/crm/prospects/${prospect.id}`,
    detail: t('crm.components.duplicates.prospectDetail', { status: prospect.status, on: matchedOn(prospect.matched) }),
    mergeable: false,
  })),
])
const total = computed(() => rows.value.length)
const visible = computed(() => !dismissed.value && total.value > 0)

// "Not a duplicate": remembered by the API for this pair, both ways.
const dismissing = ref<string | null>(null)
const onDismiss = async (row: DuplicateRow) => {
  if (dismissing.value) return
  dismissing.value = `${row.kind}-${row.id}`
  try {
    await store.value.dismissDuplicate(props.recordId, { kind: row.kind, id: row.id })
    const key = `${row.kind}s` as const
    if (matches.value) {
      matches.value = { ...matches.value, [key]: (matches.value[key] as DuplicateMatch[]).filter(match => match.id !== row.id) }
    }
    success(t('crm.components.duplicates.dismissed'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    dismissing.value = null
  }
}

const mergeOpen = ref(false)
const mergeSourceIds = ref<number[]>([])
const openMerge = (id: number) => {
  mergeSourceIds.value = [id]
  mergeOpen.value = true
}
const onMerged = () => {
  emit('merged')
  load()
}
</script>
