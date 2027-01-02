<template>
  <!-- Scope added after the Deal was Won: written down, sent, approved, and
  then part of the payment schedule and of what the customer owes. -->
  <ContainerTemplate data-cy="change-requests">
    <div class="mb-4 flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle>{{ t('scoping.changeRequests.title') }}</CardTitle>
        <p class="text-xs text-(--color-gray)">{{ t('scoping.changeRequests.hint') }}</p>
      </div>
      <ButtonPrimary v-if="canEdit && won" :label="t('scoping.changeRequests.add')" icon="material-symbols:add" small fit-content data-cy="change-add" @click="openEdit(null)" />
    </div>

    <p v-if="requests.length === 0" class="text-sm text-(--color-gray)" data-cy="change-empty">{{ t('scoping.changeRequests.empty') }}</p>
    <ul v-else class="divide-y divide-(--color-light-gray-2)">
      <li v-for="request in requests" :key="request.id" class="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between" :data-cy="`change-${request.id}`">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2 text-sm">
            <span class="font-medium break-words">{{ changeRequestName(request) }}</span>
            <UBadge size="sm" variant="subtle" :color="CHANGE_REQUEST_COLORS[request.status]" :data-cy="`change-status-${request.id}`">{{ t(`scoping.changeRequests.statuses.${request.status}`) }}</UBadge>
          </p>
          <p v-if="request.description" class="line-clamp-2 text-sm break-words whitespace-pre-line text-(--color-dark-gray)">{{ request.description }}</p>
          <p class="text-xs text-(--color-gray)">
            <template v-if="request.status === 'cancelled'">{{ t('scoping.changeRequests.cancelledBecause', { reason: request.cancel_reason }) }}</template>
            <template v-else-if="request.status === 'approved'">{{ t('scoping.changeRequests.approvedBy', { name: request.approved_by_name, date: request.approved_on ? dateFormat(request.approved_on) : '-' }) }}</template>
          </p>
        </div>
        <div class="flex shrink-0 items-center gap-2 max-sm:justify-between">
          <span class="text-sm tabular-nums sm:text-right">
            <template v-if="request.total_amount > 0">
              {{ currency(request.total_amount) }}
              <span class="block text-xs text-(--color-gray)">{{ t(request.vat_enabled ? 'scoping.changeRequests.inclVat' : 'scoping.changeRequests.exclVat') }}</span>
            </template>
            <template v-else>{{ t('scoping.changeRequests.free') }}</template>
          </span>
          <span class="flex items-center gap-1">
            <UButton
              v-if="canEdit && won && isOpen(request)"
              size="sm"
              variant="outline"
              class="rounded-full"
              :label="t('scoping.changeRequests.approve')"
              :data-cy="`change-approve-${request.id}`"
              @click="openApprove(request)"
            />
            <UDropdownMenu v-if="menuOf(request).length" :items="menuOf(request)">
              <UButton size="sm" color="neutral" variant="ghost" icon="material-symbols:more-vert" :aria-label="t('scoping.changeRequests.actions', { name: changeRequestName(request) })" :data-cy="`change-menu-${request.id}`" />
            </UDropdownMenu>
          </span>
        </div>
      </li>
    </ul>

    <CrmChangeRequestModal v-model:open="editOpen" :request="target" @submit="onSave" />
    <CrmChangeApprovalModal v-model:open="approveOpen" :request="target" @submit="onApprove" />
    <CrmChangeCancelModal v-model:open="cancelOpen" :request="target" @submit="onCancel" />
    <CrmConfirmDeleteModal v-model:open="deleteOpen" :body="target ? t('scoping.changeRequests.deleteBody', { name: changeRequestName(target) }) : ''" @confirm="onDelete" />
  </ContainerTemplate>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'

const props = defineProps<{ dealId: number, canEdit: boolean, won: boolean }>()
// The payment schedule changed: an approval added to it, a cancel took away.
const emit = defineEmits<{ scheduleChanged: [] }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { currency, dateFormat } = useFormatter()
const { copyText } = useCopyText()
const { hasRole } = useRole()
const { changeRequestName, changeRequestMessage } = useScopingLabels()
const scopingStore = useScopingStore()

const requests = computed(() => scopingStore.changeRequestsFor(props.dealId).slice().sort((a, b) => b.number - a.number))

const isOpen = (request: ChangeRequest) => request.status === 'draft' || request.status === 'sent'

const target = ref<ChangeRequest | null>(null)
const editOpen = ref(false)
const approveOpen = ref(false)
const cancelOpen = ref(false)
const deleteOpen = ref(false)
const openEdit = (request: ChangeRequest | null) => {
  target.value = request
  editOpen.value = true
}
const openApprove = (request: ChangeRequest) => {
  target.value = request
  approveOpen.value = true
}

// Toasts either way; a failure keeps the dialog open with its fields marked.
const run = async (write: () => Promise<unknown>, done: string) => {
  try {
    await write()
    success(done)
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}

const onSave = (payload: ChangeRequestPayload) => {
  const request = target.value
  return request
    ? run(() => scopingStore.patchChangeRequest(request.id, payload), t('scoping.changeRequests.updated'))
    : run(() => scopingStore.addChangeRequest(props.dealId, payload), t('scoping.changeRequests.added'))
}
const onApprove = async (approval: ChangeRequestApproval) => {
  const request = target.value
  if (!request) return
  const failure = await run(
    () => scopingStore.approveChangeRequest(request.id, approval),
    t(request.total_amount > 0 ? 'scoping.changeRequests.approvedScheduled' : 'scoping.changeRequests.approvedToast'),
  )
  if (!failure) emit('scheduleChanged')
  return failure
}
const onCancel = async (reason: string) => {
  const request = target.value
  if (!request) return
  const failure = await run(() => scopingStore.cancelChangeRequest(request.id, reason), t('scoping.changeRequests.cancelledToast'))
  if (!failure) emit('scheduleChanged')
  return failure
}
const onDelete = async () => {
  const request = target.value
  if (request) await run(() => scopingStore.removeChangeRequest(request.id), t('scoping.changeRequests.deleted'))
  deleteOpen.value = false
}
const setStatus = (request: ChangeRequest, status: ChangeRequestStatus, done: string) =>
  run(() => scopingStore.patchChangeRequest(request.id, { status }), done)

const menuOf = (request: ChangeRequest): DropdownMenuItem[] => {
  const copy: DropdownMenuItem = { label: t('scoping.changeRequests.copy'), icon: 'material-symbols:content-copy-outline', onSelect: () => { copyText(changeRequestMessage(request), t('scoping.changeRequests.copied')) } }
  if (request.status === 'cancelled') return []
  if (request.status === 'approved') {
    return hasRole(...MANAGER_ROLES)
      ? [copy, { label: t('scoping.changeRequests.cancelRequest'), icon: 'material-symbols:cancel-outline', color: 'error', onSelect: () => { target.value = request; cancelOpen.value = true } }]
      : [copy]
  }
  if (!props.canEdit) return [copy]
  return [
    copy,
    ...(request.status === 'draft' ? [{ label: t('scoping.changeRequests.markSent'), icon: 'material-symbols:send-outline', onSelect: () => { setStatus(request, 'sent', t('scoping.changeRequests.sentToast')) } }] : []),
    { label: t('scoping.changeRequests.edit'), icon: 'material-symbols:edit-outline', onSelect: () => openEdit(request) },
    request.status === 'rejected'
      ? { label: t('scoping.changeRequests.reopen'), icon: 'material-symbols:undo', onSelect: () => { setStatus(request, 'draft', t('scoping.changeRequests.updated')) } }
      : { label: t('scoping.changeRequests.reject'), icon: 'material-symbols:block', onSelect: () => { setStatus(request, 'rejected', t('scoping.changeRequests.rejectedToast')) } },
    { label: t('scoping.changeRequests.delete'), icon: 'material-symbols:delete-outline', color: 'error' as const, onSelect: () => { target.value = request; deleteOpen.value = true } },
  ]
}
</script>
