<template>
  <div>
    <ContainerTemplate>
      <UAlert
        v-if="showContractGateWarning"
        class="mb-4"
        color="warning"
        variant="subtle"
        icon="material-symbols:warning-outline"
        :title="t('crm.deals.detail.contractRequiredWarning')"
      />
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{{ t('crm.contracts.detail.title') }}</CardTitle>
        <div class="flex gap-2">
          <ButtonPrimary
            :label="t('crm.contracts.detail.createContract')"
            icon="material-symbols:add"
            small
            @click="openAddContract"
          />
          <input
            ref="contractFileInputRef"
            type="file"
            accept="application/pdf"
            class="hidden"
            @change="onContractFileSelected"
          >
        </div>
      </div>

      <div v-if="contractsPending && dealContracts.length === 0" class="flex flex-col gap-3" data-cy="contracts-loading">
        <USkeleton v-for="i in 2" :key="`contract-skeleton-${i}`" class="h-24 w-full rounded-lg" />
      </div>
      <TableEmpty
        v-else-if="dealContracts.length === 0"
        :title="t('crm.contracts.detail.noContracts')"
        icon="material-symbols:contract-outline"
      />
      <div v-else class="flex flex-col gap-3">
        <div v-for="{ contract, expiry, lapsed, signed } in contractRows" :key="contract.id" class="rounded-lg border border-(--color-light-gray-2) p-4">
          <!-- Wraps below ~400px: the status select + linked-quote text +
               download button don't fit one non-wrapping row on a phone. -->
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <!-- A signed contract is locked (the API answers 409 to any
                 status/quote/end-date change): a Signed badge, not a select. -->
            <UBadge
              v-if="signed"
              :color="contractStatusBadgeColor('signed')"
              variant="subtle"
              icon="material-symbols:lock-outline"
              :data-cy="`contract-status-${contract.id}`"
            >
              {{ contractStatusLabel('signed') }}
            </UBadge>
            <!-- Signed isn't offered: it comes only from uploading the
                 signed document. -->
            <InputSelect
              v-else
              :key="`contract-status-${contract.id}-${statusSelectResetKey}`"
              :model-value="contract.status"
              :options="contractEditableStatusOptions"
              :aria-label="t('crm.contracts.detail.contractStatus')"
              small
              class="w-32 shrink-0"
              :name="`contract-status-${contract.id}`"
              :data-cy="`contract-status-${contract.id}`"
              @update:model-value="(value: string) => requestContractStatusChange(contract, value as ContractStatus)"
            />
            <!-- A Signed contract past its end date stays signed (it keeps
                 satisfying the Won gate), so the server-derived Expired shows
                 beside its Signed badge. -->
            <UBadge
              v-if="lapsed"
              size="sm"
              :color="contractStatusBadgeColor('expired')"
              variant="subtle"
              :data-cy="`contract-effective-status-${contract.id}`"
            >
              {{ contractStatusLabel('expired') }}
            </UBadge>
            <div class="flex min-w-0 items-center gap-3">
              <span class="min-w-0 text-xs text-(--color-gray)">
                {{ contract.quote_id ? t('crm.contracts.detail.linkedQuote', { id: contract.quote_id }) : t('crm.contracts.detail.noLinkedQuote') }}
              </span>
              <span v-if="contract.end_date" class="text-xs text-(--color-gray)" :data-cy="`contract-end-date-${contract.id}`">
                {{ t('crm.contracts.detail.endsOn', { date: dateFormat(contract.end_date) }) }}
              </span>
              <UBadge
                v-if="expiry"
                size="sm"
                :color="expiry.color"
                variant="subtle"
                icon="material-symbols:event-busy-outline"
              >
                {{ expiry.label }}
              </UBadge>
              <UButton
                v-if="!signed"
                icon="material-symbols:edit-outline"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="t('crm.contracts.detail.editContract')"
                :data-cy="`contract-edit-${contract.id}`"
                @click="openEditContract(contract)"
              />
              <UButton
                icon="material-symbols:download"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="t('crm.contracts.detail.downloadPdf')"
                @click="onExportContractPdf(contract.id)"
              />
            </div>
          </div>

          <p v-if="signed" class="mb-2 text-xs text-(--color-gray)" :data-cy="`contract-locked-${contract.id}`">{{ t('crm.contracts.detail.signedLocked') }}</p>
          <div v-if="contract.signed_file_url" class="flex items-center justify-between gap-3 rounded-lg bg-(--color-light-gray-1) p-3">
            <div class="flex min-w-0 items-center gap-3">
              <UIcon name="material-symbols:picture-as-pdf-outline" class="size-8 shrink-0 text-(--color-danger-toast)" />
              <p class="truncate text-sm font-medium">
                {{ contract.signed_date ? t('crm.contracts.detail.uploadedOn', { date: dateTimeFormat(contract.signed_date.toISOString()) }) : '-' }}
              </p>
            </div>
            <UButton
              icon="material-symbols:open-in-new"
              variant="ghost"
              color="neutral"
              size="xs"
              :aria-label="t('crm.contracts.detail.viewDocument')"
              :loading="!!openingUpload && openingUpload === contract.signed_file_url"
              @click="() => { openUpload(contract.signed_file_url ?? '', `contract-${contract.id}.pdf`) }"
            />
          </div>
          <ButtonPrimary
            v-else-if="!signed"
            :label="t('crm.contracts.detail.uploadSignedDocument')"
            icon="material-symbols:upload-file-outline"
            outline
            small
            :data-cy="`contract-upload-${contract.id}`"
            @click="requestContractUpload(contract)"
          />
        </div>
      </div>
    </ContainerTemplate>

    <!-- Expired is the hard-to-reverse status move: confirmed first;
         cancelling re-renders the select back to the saved status. -->
    <CrmConfirmDeleteModal
      :open="pendingStatusChange !== null"
      :title="t('crm.contracts.detail.confirmStatusTitle')"
      :body="pendingStatusChange ? t('crm.contracts.detail.confirmStatusBody', { status: contractStatusLabel(pendingStatusChange.status) }) : ''"
      :confirm-label="t('crm.contracts.detail.confirmStatusConfirm')"
      :confirm-color="pendingStatusChange?.status === 'expired' ? 'error' : 'primary'"
      @update:open="(value: boolean) => { if (!value) cancelContractStatusChange() }"
      @confirm="confirmContractStatusChange"
    />

    <!-- Uploading the signed document locks the contract, end date
         included: offer to set one first when it's missing. Three
         outcomes (set it / upload anyway / ✕), so not CrmConfirmDeleteModal. -->
    <UModal
      :open="endDatePromptContract !== null"
      :title="t('crm.contracts.detail.endDateBeforeUploadTitle')"
      :description="t('crm.contracts.detail.endDateBeforeUploadBody')"
      @update:open="(value: boolean) => { if (!value) endDatePromptContract = null }"
    >
      <template #footer>
        <div class="flex w-full flex-wrap justify-end gap-3" data-cy="contract-end-date-prompt">
          <ButtonPrimary :label="t('crm.contracts.detail.uploadWithoutEndDate')" outline data-cy="contract-upload-without-end-date" @click="onUploadWithoutEndDate" />
          <ButtonPrimary :label="t('crm.contracts.detail.setEndDate')" data-cy="contract-set-end-date" @click="onSetEndDateFirst" />
        </div>
      </template>
    </UModal>

    <CrmAddContractModal
      v-model:open="addContractOpen"
      :quotes="dealQuotes"
      :record="editingContract"
      @submit="onAddContract"
      @update="onUpdateContract"
    />

    <!-- A signed contract usually means the deal is won: offer that next.
         Yes runs the full Won hand-off (which includes Create Project); No
         still offers Create Project on its own (FR-CRM-048), so either way
         the rep sees exactly one Project prompt. -->
    <CrmConfirmDeleteModal
      :open="markWonPromptOpen"
      :title="t('crm.contracts.detail.markDealWonTitle')"
      :body="t('crm.contracts.detail.markDealWonBody', { title: deal?.title || '' })"
      :cancel-label="t('crm.contracts.detail.markDealWonDecline')"
      :confirm-label="t('crm.deals.detail.markWon')"
      confirm-color="success"
      @update:open="(value: boolean) => { if (!value) onDeclineMarkWon() }"
      @confirm="onConfirmMarkWon"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { isAxiosError } from 'axios'
import { MAX_QUOTATION_FILE_SIZE, useDownloadPdfBlob } from '~/composables/utils/usePdfExport'

const { t } = useI18n()
const { openUpload, opening: openingUpload } = useOpenUpload()

const { dateFormat, dateTimeFormat } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const contractsStore = useContractsStore()
const quotesStore = useQuotesStore()
const downloadPdfBlob = useDownloadPdfBlob()
const { contractStatusLabel, contractStatusBadgeColor, contractEditableStatusOptions } = useContractStatusColor()

const { dealId, deal } = useCurrentDeal()
const dealContracts = computed(() => contractsStore.forDeal(dealId))
// The "create contract" modal offers linking to one of the deal's quotes, so
// this tab needs the Quotes store populated even if the Quotes tab hasn't
// been visited yet in this session.
const dealQuotes = computed(() => quotesStore.forDeal(dealId))

// Same FR-CRM-045 gate as pages/crm/deals/[id]/index.vue's own warning; this
// is the tab a rep actually fixes it from, so it gets the same banner.
// useContractGate also owns the Contracts/AppSettings fetch-on-mount
// (guarded on already-loaded), so there's nothing left to fetch here beyond
// Quotes.
const { showContractGateWarning, contractsPending } = useContractGate(dealId, deal)

// A 409 here means the contract is signed (locked): likely signed in
// another tab meanwhile: say so and re-read the list.
const notifyContractError = (err: unknown) => {
  if (isAxiosError(err) && err.response?.status === 409) {
    error(t('crm.contracts.detail.lockedConflict'))
    contractsStore.fetchForDeal(dealId).catch(notifyApiError)
    return
  }
  error(getApiErrorMessage(err, t('global.genericError')))
}

onMounted(() => {
  quotesStore.fetchForDeal(dealId).catch(notifyApiError)
})

const addContractOpen = ref(false)
const editingContract = ref<Contract | null>(null)
const openAddContract = () => {
  editingContract.value = null
  addContractOpen.value = true
}
const openEditContract = (contract: Contract) => {
  editingContract.value = contract
  addContractOpen.value = true
}

// Only a signed contract "ends" (that's also all the contract_expiry rule
// watches); an expired one already has its own status.
const EXPIRY_LABEL_KEYS = { past: 'crm.contracts.detail.endedDaysAgo', today: 'crm.contracts.detail.endsToday', future: 'crm.contracts.detail.endsInDays' }
// `signed` keys off the stored status (a signed contract past its end date
// shows as Expired but stays signed and locked).
const contractRows = computed(() => dealContracts.value.map(contract => ({
  contract,
  signed: contract.status === 'signed',
  expiry: contract.status === 'signed' ? countdownBadge(contract.end_date, EXPIRY_LABEL_KEYS, t) : null,
  // Read-only, server-derived (Contract.effective_status); never sent back.
  lapsed: contract.status === 'signed' && contract.effective_status === 'expired',
})))

const onUpdateContract = async (changes: { quote_id?: number, end_date: string | null }) => {
  if (!editingContract.value) return
  try {
    // contractsStore.update is a real partial merge server-side.
    await contractsStore.update(editingContract.value.id, changes)
    success(t('crm.contracts.detail.updateSuccess'))
  } catch (err) {
    notifyContractError(err)
    return false
  }
}

// Signing a Contract (uploading the signed document) is a real "we now have
// a customer engagement" moment (FR-CRM-048). While the Deal is still open, ask to mark it Won first: the
// Won hand-off (follow-up task + Create Project) is the layout's shared
// instance, so its one Create Project modal is reused rather than a second
// copy opening here. An already-Won (or Lost) Deal just gets Create Project.
const { markWon, promptCreateProject } = injectDealWonHandoff()
const notifyStageChangeError = useStageChangeErrorNotifier()
const markWonPromptOpen = ref(false)
const promptProjectIfSigned = (contract: { status: ContractStatus }) => {
  if (contract.status !== 'signed' || !deal.value) return
  if (deal.value.status === 'open') markWonPromptOpen.value = true
  else promptCreateProject(deal.value)
}
// Yes asks the Deal Outcome Factors review (as every move into Won does);
// cancelling it counts as No, so Create Project is still offered.
const outcomePrompt = useOutcomePrompt()
const pipelineStagesStore = usePipelineStagesStore()
const onConfirmMarkWon = async () => {
  if (!deal.value) return
  markWonPromptOpen.value = false
  const review = await outcomePrompt.ask('won', { name: deal.value.title, stage: pipelineStagesStore.wonStageName })
  if (!review) {
    onDeclineMarkWon()
    return
  }
  try {
    await markWon(deal.value, review)
  } catch (err) {
    notifyStageChangeError(err)
  }
}
const onDeclineMarkWon = () => {
  markWonPromptOpen.value = false
  if (deal.value) promptCreateProject(deal.value)
}

const onAddContract = async (contract: { status: ContractStatus, quote_id?: number, end_date: string | null }) => {
  try {
    await contractsStore.add(dealId, contract)
    success(t('crm.contracts.detail.createSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

// The signed-document upload is scoped to a specific Contract (POST /contracts/:id/upload),
// not the Deal, so the hidden file input's target contract is tracked separately from
// which button triggered it; mirrors the click-to-open-file-picker pattern used for Quotes.
const pendingContractUploadId = ref<number | null>(null)
const contractFileInputRef = ref<HTMLInputElement | null>(null)

const triggerContractUpload = (contractId: number) => {
  pendingContractUploadId.value = contractId
  contractFileInputRef.value?.click()
}

const endDatePromptContract = ref<Contract | null>(null)
const requestContractUpload = (contract: Contract) => {
  if (contract.end_date) triggerContractUpload(contract.id)
  else endDatePromptContract.value = contract
}
const onSetEndDateFirst = () => {
  const contract = endDatePromptContract.value
  endDatePromptContract.value = null
  if (contract) openEditContract(contract)
}
// Opens the file picker straight from this click (browsers only allow it
// from a user gesture).
const onUploadWithoutEndDate = () => {
  const contract = endDatePromptContract.value
  endDatePromptContract.value = null
  if (contract) triggerContractUpload(contract.id)
}

const onContractFileSelected = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  const contractId = pendingContractUploadId.value
  input.value = ''
  pendingContractUploadId.value = null
  if (!file || !contractId) return

  if (file.type !== 'application/pdf') {
    error(t('crm.contracts.detail.invalidFileType'))
    return
  }
  if (file.size > MAX_QUOTATION_FILE_SIZE) {
    error(t('crm.contracts.detail.fileTooLarge'))
    return
  }

  try {
    const updated = await contractsStore.upload(contractId, file)
    success(t('crm.contracts.detail.uploadSuccess'))
    promptProjectIfSigned(updated)
  } catch (err) {
    notifyContractError(err)
  }
}

const onExportContractPdf = (contractId: number) => downloadPdfBlob(`/contracts/${contractId}/export-pdf`, `contract-${contractId}.pdf`)

// Signed isn't selectable (upload only), so Expired is the one to confirm.
const CONFIRMED_CONTRACT_STATUSES: ContractStatus[] = ['expired']

const {
  pending: pendingStatusChange,
  resetKey: statusSelectResetKey,
  request: requestContractStatusChange,
  cancel: cancelContractStatusChange,
  confirm: confirmContractStatusChange,
} = useConfirmedStatusChange<ContractStatus, Contract>({
  confirmStatuses: CONFIRMED_CONTRACT_STATUSES,
  notifyError: notifyContractError,
  save: async (contract, status) => {
    // contractsStore.update is a real partial merge server-side (see
    // CLAUDE.md's full-record-PUT note), so a status-only body is safe here.
    await contractsStore.update(contract.id, { status })
    success(t('crm.contracts.detail.updateStatusSuccess'))
  },
})
</script>
