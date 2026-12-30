import { useI18n } from 'vue-i18n'
import { closeDateRequiredAt } from './useDealCloseDate'

// Sending a quote to the customer in one step (CrmSendQuoteModal, opened from
// the quote editor and the Deal's Quotes tab): mark it Sent, download the PDF,
// prepare the message to paste, then log it, add a follow-up task and move the
// Deal's stage, whichever the rep left ticked. The CRM sends nothing itself:
// the rep still presses send in LINE or email.

// A new quote's validity, and what the send dialog fills in when a quote has
// none: without a date the "quote expiring" alert can never fire.
export const DEFAULT_QUOTE_VALIDITY_DAYS = 30
export const QUOTE_FOLLOW_UP_DAYS = 3

// The seeded stage a sent quote belongs in. Only a preselection: a pipeline
// where an Admin renamed or removed it starts on "Keep in <stage>".
export const SEEDED_PROPOSAL_STAGE = 'Proposal Sent'

// What the dialog hands its page to save on the quote itself.
export interface QuoteSendSubmit {
  // 'YYYY-MM-DD'.
  validity_date: string
}

// Everything that happens after the quote is Sent. null = left unticked.
export interface QuoteSendPlan {
  logActivity: boolean
  task: { title: string, due_date: string } | null
  // A later open stage, or null to leave the Deal where it is.
  stage: string | null
  // Asked only when `stage` needs one and the Deal has none.
  expected_close_date: string | null
}

export type QuoteSendStep = 'activity' | 'task' | 'stage'

// The open stages a Deal can move on to from `current`, in board order. A
// Won/Lost Deal has none: sending a quote never reopens it.
export const quoteSendStages = (openOrder: readonly string[], deal: Pick<Deal, 'stage' | 'status'>): string[] => {
  if (deal.status !== 'open') return []
  const at = openOrder.indexOf(deal.stage)
  return at === -1 ? [] : openOrder.slice(at + 1)
}

export const quoteSendNeedsCloseDate = (openOrder: readonly string[], deal: Pick<Deal, 'expected_close_date'>, stage: string | null): boolean =>
  !!stage && !deal.expected_close_date && closeDateRequiredAt(openOrder, stage)

export const quoteLabel = (quote: Pick<Quote, 'id' | 'number'>): string => quote.number || `#${quote.id}`

export const useQuoteSend = () => {
  const { t } = useI18n()
  const { notifyApiError } = useApiErrorNotifier()
  const { currency, dateFormat } = useFormatter()
  const notifyStageChangeError = useStageChangeErrorNotifier()
  const downloadPdfBlob = useDownloadPdfBlob()
  const { error } = useNotify()
  const fetchUpload = useUploadBlob()
  const activitiesStore = useActivitiesStore()
  const tasksStore = useTasksStore()
  const dealsStore = useDealsStore()

  // The message to paste into LINE or an email. An uploaded PDF whose lines
  // couldn't be read has no total, so that line is left out.
  const messageFor = (input: { quote: Quote, deal: Pick<Deal, 'title'>, contactName?: string | null, senderName?: string, validityDate?: string }): string => {
    const total = quoteTotalsOf(input.quote).grandTotal
    const number = quoteLabel(input.quote)
    return [
      input.contactName ? t('crm.quotes.send.message.greeting', { name: input.contactName }) : t('crm.quotes.send.message.greetingNoName'),
      '',
      total > 0
        ? t('crm.quotes.send.message.body', { number, title: input.deal.title, total: currency(total) })
        : t('crm.quotes.send.message.bodyNoTotal', { number, title: input.deal.title }),
      ...(input.validityDate ? [t('crm.quotes.send.message.validUntil', { date: dateFormat(dateOnlyToLocalNoon(input.validityDate)) })] : []),
      '',
      t('crm.quotes.send.message.closing'),
      ...(input.senderName ? ['', input.senderName] : []),
    ].join('\n')
  }

  // Saves the file the customer gets: our PDF, or the uploaded one as it is.
  // Ask for it only once the quote is Sent, or ours is stamped DRAFT.
  const downloadPdf = async (quote: Quote): Promise<void> => {
    const fileName = quote.file_name || `${quote.number || `quote-${quote.id}`}.pdf`
    if (!quote.file_url) {
      await downloadPdfBlob(`/quotes/${quote.id}/export-pdf`, fileName)
      return
    }
    try {
      const url = URL.createObjectURL(await fetchUpload(quote.file_url, 'application/pdf'))
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (err) {
      error(t(getApiErrorStatus(err) === 404 ? 'global.fileMissing' : 'global.fileOpenFailed'))
    }
  }

  // Runs the plan and resolves the steps that worked. The quote is already
  // Sent, so one failing step is toasted on its own and the rest still run.
  const runPlan = async (quote: Quote, deal: Deal, plan: QuoteSendPlan, contactName?: string | null): Promise<QuoteSendStep[]> => {
    const done: QuoteSendStep[] = []
    const attempt = async (step: QuoteSendStep, action: () => Promise<unknown>, report: (err: unknown) => void = notifyApiError) => {
      try {
        await action()
        done.push(step)
      } catch (err) {
        report(err)
      }
    }

    if (plan.logActivity) {
      const total = quoteTotalsOf(quote).grandTotal
      const note = [
        contactName
          ? t('crm.quotes.send.activityNoteTo', { number: quoteLabel(quote), name: contactName })
          : t('crm.quotes.send.activityNote', { number: quoteLabel(quote) }),
        ...(total > 0 ? [currency(total)] : []),
      ].join(' · ')
      await attempt('activity', () => activitiesStore.add({
        type: 'note', subject: '', notes: legacyTextToHtml(note), related_type: 'deal', related_id: deal.id,
      }))
    }
    if (plan.task) {
      const { title, due_date } = plan.task
      await attempt('task', () => tasksStore.add({
        related_type: 'deal',
        related_id: deal.id,
        title,
        description: '',
        due_date: dateOnlyToLocalNoon(due_date),
        priority: 'medium',
        assigned_to: deal.assigned_to,
      }))
    }
    if (plan.stage) {
      const { stage, expected_close_date } = plan
      await attempt('stage', async () => {
        if (expected_close_date) await dealsStore.patch(deal.id, { expected_close_date: dateOnlyToLocalNoon(expected_close_date) })
        await dealsStore.updateStage(deal.id, stage as DealStage)
      }, notifyStageChangeError)
    }
    return done
  }

  return { messageFor, downloadPdf, runPlan }
}
