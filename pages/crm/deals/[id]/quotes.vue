<template>
  <div>
    <ContainerTemplate>
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{{ t('crm.deals.detail.quotesTitle') }}</CardTitle>
        <div class="flex flex-wrap gap-2">
          <ButtonPrimary
            :label="t('crm.deals.detail.createQuote')"
            icon="material-symbols:add"
            outline
            small
            @click="navigateTo(`/crm/quotes/create?deal_id=${dealId}`)"
          />
          <input
            ref="fileInputRef"
            type="file"
            accept="application/pdf"
            class="hidden"
            @change="onFileSelected"
          >
          <ButtonPrimary
            :label="t('crm.deals.detail.uploadQuotation')"
            icon="material-symbols:upload-file-outline"
            small
            @click="fileInputRef?.click()"
          />
        </div>
      </div>

      <div v-if="loading && dealQuotes.length === 0" class="flex flex-col gap-3" data-cy="quotes-loading">
        <USkeleton v-for="i in 2" :key="`quote-skeleton-${i}`" class="h-24 w-full rounded-lg" />
      </div>
      <TableEmpty
        v-else-if="dealQuotes.length === 0"
        :title="t('crm.deals.detail.noQuotes')"
        icon="material-symbols:request-quote-outline"
      />
      <div v-else class="flex flex-col gap-3">
        <div v-for="quote in dealQuotes" :key="quote.id" class="rounded-lg border border-(--color-light-gray-2) p-4">
          <!-- Wraps below ~400px: select + validity text + action icons don't
               fit one non-wrapping row on a phone. -->
          <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div class="flex min-w-0 flex-wrap items-center gap-2">
              <span v-if="quote.number" class="text-sm font-medium">{{ quote.number }}</span>
              <UBadge v-if="quote.revision_no" size="sm" color="neutral" variant="outline" :data-cy="`quote-revision-${quote.id}`">
                {{ t('crm.quotes.revision.label', { n: quote.revision_no }) }}
              </UBadge>
              <UBadge v-if="!quote.file_name" :color="quoteStatusBadgeColor(quote.status)" variant="subtle">{{ quoteStatusLabel(quote.status) }}</UBadge>
              <!-- Uploaded (PDF) quotes have no structured-items editor page of
              their own (pages/crm/quotes/[id].vue is items-only), so this is
              the only place their status can move past Draft: offering only
              the moves the API allows from the saved status. -->
              <InputSelect
                v-else
                :key="`quote-status-${quote.id}-${statusSelectResetKey}`"
                :model-value="storedQuoteStatus(quote.status)"
                :options="quoteStatusOptionsFor(quote.status)"
                :aria-label="t('crm.deals.detail.quoteStatus')"
                small
                class="w-36 shrink-0"
                :name="`quote-status-${quote.id}`"
                :disable="quote.status === 'rejected'"
                :data-cy="`quote-status-${quote.id}`"
                @update:model-value="(value: string) => onQuoteStatusPick(quote, value as QuoteStatus)"
              />
            </div>
            <div class="flex min-w-0 flex-wrap items-center gap-3">
              <span class="text-xs text-(--color-gray)">{{ t('crm.deals.detail.validUntil', { date: quote.validity_date ? dateFormat(quote.validity_date.toISOString()) : '-' }) }}</span>
              <ButtonPrimary
                v-if="quote.status === 'draft'"
                :label="t('crm.quotes.send.button')"
                icon="material-symbols:send-outline"
                outline
                small
                :data-cy="`quote-send-${quote.id}`"
                @click="openSend(quote)"
              />
              <template v-if="!quote.file_name">
                <UButton
                  icon="material-symbols:edit-outline"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="t('crm.deals.detail.editQuote')"
                  @click="() => { navigateTo(`/crm/quotes/${quote.id}`) }"
                />
                <UButton
                  icon="material-symbols:content-copy-outline"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="t('crm.quotes.detail.duplicate')"
                  :loading="duplicatingId === quote.id"
                  :disabled="duplicatingId !== null"
                  :data-cy="`quote-duplicate-${quote.id}`"
                  @click="onDuplicateQuote(quote.id)"
                />
                <UButton
                  icon="material-symbols:download"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="t('crm.deals.detail.downloadPdf')"
                  @click="onExportQuotePdf(quote.id)"
                />
              </template>
            </div>
          </div>

          <div v-if="quote.file_name" class="flex items-center justify-between gap-3 rounded-lg bg-(--color-light-gray-1) p-3">
            <div class="flex min-w-0 items-center gap-3">
              <UIcon name="material-symbols:picture-as-pdf-outline" class="size-8 shrink-0 text-(--color-danger-toast)" />
              <div class="min-w-0">
                <p class="truncate text-sm font-medium">{{ quote.file_name }}</p>
                <p class="text-xs text-(--color-gray)">
                  {{ formatFileSize(quote.file_size) }} · {{ t('crm.deals.detail.uploadedOn', { date: quote.uploaded_at ? dateTimeFormat(quote.uploaded_at.toISOString()) : '-' }) }}
                </p>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1">
              <UButton
                icon="material-symbols:open-in-new"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="t('crm.deals.detail.viewPdf')"
                :loading="!!openingUpload && openingUpload === quote.file_url"
                @click="() => { openUpload(quote.file_url ?? '', quote.file_name || `quote-${quote.id}.pdf`, 'application/pdf') }"
              />
              <!-- Only a Draft can be deleted (the API answers 409 otherwise). -->
              <UButton
                v-if="quote.status === 'draft'"
                icon="material-symbols:delete-outline"
                variant="ghost"
                color="error"
                size="xs"
                :aria-label="t('crm.deals.detail.removeQuotation')"
                :data-cy="`quote-delete-${quote.id}`"
                @click="requestDelete(quote)"
              />
            </div>
          </div>

          <template v-else>
            <p v-if="quote.scope_of_work" class="mb-2 whitespace-pre-wrap text-sm text-(--color-gray)">{{ quote.scope_of_work }}</p>
            <div class="overflow-x-auto">
              <table class="w-full min-w-80 text-sm">
                <tbody>
                  <tr v-for="(item, index) in quote.items" :key="index" class="border-t border-(--color-light-gray-2)">
                    <td class="max-w-60 truncate py-1">{{ item.description }}</td>
                    <td class="py-1 text-right whitespace-nowrap">x{{ item.qty }}</td>
                    <td class="py-1 text-right whitespace-nowrap">{{ currency(quoteLineTotal(item)) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </div>
      </div>
    </ContainerTemplate>

    <!-- Accepted/Rejected record the customer's decision and are hard
         to walk back: confirmed first; cancelling re-renders the select back
         to the saved status. -->
    <CrmConfirmDeleteModal
      :open="pendingStatusChange !== null"
      :title="t('crm.deals.detail.confirmQuoteStatusTitle')"
      :body="pendingStatusChange ? t('crm.deals.detail.confirmQuoteStatusBody', { status: quoteStatusLabel(pendingStatusChange.status) }) : ''"
      :confirm-label="t('crm.deals.detail.confirmQuoteStatusConfirm')"
      :confirm-color="pendingStatusChange?.status === 'accepted' ? 'primary' : 'error'"
      @update:open="(value: boolean) => { if (!value) cancelQuoteStatusChange() }"
      @confirm="confirmQuoteStatusChange"
    />

    <CrmSupersedeAcceptedQuotesModal :supersede="supersede" />

    <CrmSendQuoteModal :open="sendOpen" :quote="sendTarget" :deal="deal" :contact="contact" :save="onSend" @update:open="onSendOpenChange" />

    <CrmConfirmDeleteModal
      v-model:open="open"
      :body="target ? t('crm.deals.detail.removeQuotationConfirmBody', { name: target.file_name || target.number || `#${target.id}` }) : ''"
      @confirm="confirmRemoveQuote"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MAX_QUOTATION_FILE_SIZE, useDownloadPdfBlob } from '~/composables/utils/usePdfExport'
import type { QuoteSendSubmit } from '~/composables/utils/useQuoteSend'

const { t } = useI18n()
const { openUpload, opening: openingUpload } = useOpenUpload()

const { dateFormat, dateTimeFormat, currency } = useFormatter()
const { success, error } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const quotesStore = useQuotesStore()
const downloadPdfBlob = useDownloadPdfBlob()
const { quoteStatusBadgeColor, quoteStatusLabel, quoteStatusOptionsFor } = useQuoteStatusColor()
const notifyQuoteError = useQuoteErrorNotifier()

const { dealId, deal } = useCurrentDeal()
const dealQuotes = computed(() => quotesStore.forDeal(dealId))

// Skeletons (not the empty state) until the first fetch settles.
const loading = ref(true)
const refetchQuotes = () => quotesStore.fetchForDeal(dealId).catch(notifyApiError)
onMounted(() => {
  refetchQuotes().finally(() => { loading.value = false })
})

const fileInputRef = ref<HTMLInputElement | null>(null)

const formatFileSize = (bytes?: number) => {
  if (!bytes) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const onFileSelected = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  if (file.type !== 'application/pdf') {
    error(t('crm.deals.detail.invalidFileType'))
    return
  }
  if (file.size > MAX_QUOTATION_FILE_SIZE) {
    error(t('crm.deals.detail.fileTooLarge'))
    return
  }

  try {
    await quotesStore.upload(dealId, file)
    success(t('crm.deals.detail.uploadSuccess'))
  } catch (err) {
    notifyApiError(err)
  }
}

const { open, target, requestDelete, closeDelete } = useDeleteConfirm<Quote>()

const confirmRemoveQuote = async () => {
  if (!target.value) return
  try {
    await quotesStore.remove(target.value.id)
    success(t('crm.deals.detail.removeQuotationSuccess'))
  } catch (err) {
    notifyQuoteError(err, refetchQuotes)
  } finally {
    closeDelete()
  }
}

// 'expired' is read-derived, never picked (QUOTE_STATUS_TRANSITIONS).
const CONFIRMED_QUOTE_STATUSES: QuoteStatus[] = ['accepted', 'rejected']

// Accepting a quote (or un-accepting one) re-syncs the Deal's value
// server-side; re-read the Deal so the new value shows.
const dealValueRefresh = useQuoteDealValueRefresh()

const {
  pending: pendingStatusChange,
  resetKey: statusSelectResetKey,
  request: requestQuoteStatusChange,
  cancel: cancelQuoteStatusChange,
  confirm: confirmQuoteStatusChange,
} = useConfirmedStatusChange<QuoteStatus, Quote>({
  confirmStatuses: CONFIRMED_QUOTE_STATUSES,
  save: (quote, status) => saveQuoteStatus(quote, status),
  notifyError: err => notifyQuoteError(err, refetchQuotes),
})

// updateStatus rebuilds the full PUT payload from the loaded Quote.
const saveQuoteStatus = async (quote: Quote, status: QuoteStatus) => {
  const before = quote.status
  const updated = await quotesStore.updateStatus(quote.id, status)
  success(t('crm.deals.detail.updateQuoteStatusSuccess'))
  await dealValueRefresh.afterQuoteStatusChange(updated.deal_id, before, updated.status)
}

// Accepting while another quote on this Deal is already Accepted asks
// whether to reject those first; that question replaces the generic
// confirm (it confirms the acceptance too); otherwise the usual flow.
const supersede = useSupersedeAcceptedQuotes()
const onQuoteStatusPick = async (quote: Quote, status: QuoteStatus) => {
  // The select shows an expired quote's stored 'sent'; re-picking that is no change.
  if (status === storedQuoteStatus(quote.status)) return
  // Draft to Sent is the send step, whichever way it's picked.
  if (status === 'sent' && quote.status === 'draft') return openSend(quote)
  const others = status === 'accepted' && quote.status !== 'accepted' ? supersede.otherAccepted(dealId, quote.id) : []
  if (others.length === 0) return requestQuoteStatusChange(quote, status)
  try {
    if (await supersede.acceptAfterResolving(others, () => saveQuoteStatus(quote, status)) === null) statusSelectResetKey.value++
  } catch (err) {
    notifyQuoteError(err, refetchQuotes)
    statusSelectResetKey.value++
  }
}

// Send a Draft (CrmSendQuoteModal): its Send button, or picking Sent on an
// uploaded one. Closing it re-renders that select on the saved status.
const contactsStore = useContactsStore()
const pipelineStagesStore = usePipelineStagesStore()
const contact = computed(() => contactsStore.items.find(c => c.id === deal.value?.contact_id) ?? null)
const sendOpen = ref(false)
const sendTarget = ref<Quote | null>(null)
const openSend = (quote: Quote) => {
  sendTarget.value = quote
  sendOpen.value = true
  // The message greets the contact and offers their LINE and email.
  if (deal.value && !contact.value) contactsStore.fetchOne(deal.value.contact_id).catch(notifyApiError)
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyApiError)
}
const onSendOpenChange = (value: boolean) => {
  sendOpen.value = value
  if (!value) statusSelectResetKey.value++
}
const onSend = async ({ validity_date }: QuoteSendSubmit): Promise<Quote | null> => {
  if (!sendTarget.value) return null
  try {
    const updated = await quotesStore.updateStatus(sendTarget.value.id, 'sent', { validity_date: new Date(validity_date) })
    success(t('crm.quotes.detail.sendSuccess'))
    return updated
  } catch (err) {
    notifyQuoteError(err, refetchQuotes)
    return null
  }
}

const { duplicatingId, duplicateQuote: onDuplicateQuote } = useDuplicateQuote()

const onExportQuotePdf = (quoteId: number) => downloadPdfBlob(`/quotes/${quoteId}/export-pdf`, `quote-${quoteId}.pdf`)
</script>
