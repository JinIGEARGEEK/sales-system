<template>
  <UCard data-cy="owner-history">
    <template #header>
      <CardTitle>{{ t('crm.deals.detail.ownerHistory') }}</CardTitle>
    </template>
    <div v-if="ownerHistory.length === 0" class="py-6 text-center text-sm text-(--color-gray)">
      {{ t('crm.deals.detail.noOwnerHistory') }}
    </div>
    <div v-else class="flex flex-col gap-4">
      <div v-for="entry in ownerHistory" :key="entry.id" class="flex gap-3">
        <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
          <UIcon name="material-symbols:swap-horiz" class="size-4 text-(--color-primary)" />
        </div>
        <div class="min-w-0 flex-1 border-b border-(--color-light-gray-2) pb-3 last:border-none">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm font-medium">
              {{ entry.before?.assigned_to
                ? t('crm.deals.detail.ownerHistoryReassigned', {
                  from: teamMembersStore.nameById(entry.before.assigned_to as number ?? null),
                  to: teamMembersStore.nameById(entry.after?.assigned_to as number ?? null),
                })
                : t('crm.deals.detail.ownerHistoryAssigned', { to: teamMembersStore.nameById(entry.after?.assigned_to as number ?? null) }) }}
            </p>
            <span class="shrink-0 text-xs text-(--color-gray)">{{ dateTimeFormat(entry.created_at.toISOString()) }}</span>
          </div>
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.deals.detail.ownerHistoryBy', { actor: actorName(entry.actor_id) }) }}</p>
        </div>
      </div>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// A Deal's reassignments, newest first (Admin/Sales Manager only: the
// caller gates it; GET /audit-log returns only stage_changed entries to
// anyone else, FR-CRM-025/M-8).
const props = defineProps<{ dealId: number }>()

const { t } = useI18n()
const { dateTimeFormat } = useFormatter()
const { hasRole } = useRole()
const { notifyApiError } = useApiErrorNotifier()
const teamMembersStore = useTeamMembersStore()
const usersStore = useUsersStore()
const auditLogStore = useAuditLogStore()

onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  // usersStore.fetchAll() hits the Admin-only /users endpoint (see
  // TestRBAC_RouteGates); only call it as Admin, or a Sales Manager
  // viewing this page would hit a 403 here, which the app's axios
  // interceptor turns into a hard redirect away from this very page.
  // actorName() below falls back to teamMembersStore for a Sales Manager.
  if (hasRole('Admin') && usersStore.items.length === 0) usersStore.fetchAll().catch(notifyApiError)
  // Every audit-log row for this Deal (per_page 200, not the admin list's
  // 20), so older reassignments aren't pushed out by other actions; there's
  // no server-side `action` filter (api-system-spec.md §8.5).
  auditLogStore.fetchAll({ entity_type: 'deal', entity_id: props.dealId, per_page: 200 }).catch(notifyApiError)
})

// Only reassignment-type audit actions belong in Owner History (created/updated
// entries for unrelated field edits also land in the same audit_log table).
const ownerHistory = computed(() => auditLogStore.items
  .filter(entry => entry.entity_type === 'deal' && entry.entity_id === props.dealId && ['reassigned', 'bulk_reassigned'].includes(entry.action))
  .sort((a, b) => b.created_at.getTime() - a.created_at.getTime()))

const actorName = (actorId: number) => {
  const user = usersStore.items.find(u => u.id === actorId)
  if (user) return `${user.first_name} ${user.last_name}`
  // usersStore is never populated for a Sales Manager (see onMounted above);
  // teamMembersStore (the non-Admin-only /team-members endpoint) covers the
  // same active-staff names instead, just without inactive users.
  const member = teamMembersStore.items.find(m => m.id === actorId)
  return member?.name ?? '-'
}
</script>
