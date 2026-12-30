import { useI18n } from 'vue-i18n'

// Saves an activity from CrmActivityComposer (the detail pages' inline note
// box) or CrmAddActivityModal (/crm/activities, Quick Add, the Overview
// Pipeline side panel): the activity itself, then (when "Create follow-up
// task" was ticked) a Task on the same record, assigned to the current
// user, so the follow-up behaves the same everywhere.
//
// Resolves a submitFailure() only when the activity itself failed, which
// keeps the modal open with the form intact and its 422 fields on the inputs
// (useAwaitableSubmit). A follow-up that fails
// after the activity saved still resolves `true`: the activity exists, so a
// second Save would log it twice; the error toast says the task is missing.
export const useLogActivity = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const activitiesStore = useActivitiesStore()
  const tasksStore = useTasksStore()
  const userStore = useUserStore()

  const logActivity = async (
    relatedType: ActivityRelatedType,
    relatedId: number,
    payload: ActivityFormSubmit,
    successMessage: string,
  ): Promise<boolean | SubmitFailure> => {
    let saved: Activity
    try {
      saved = await activitiesStore.add({
        type: payload.type,
        // Activities are logged as a note only (no subject) since
        // 2026-12-03; older ones keep theirs (activityHeadline).
        subject: '',
        notes: payload.notes,
        // Each gets an in-app "mentioned you" notification (FR-CRM-034).
        ...(payload.mentioned_user_ids?.length ? { mentioned_user_ids: payload.mentioned_user_ids } : {}),
        created_at: payload.created_at,
        related_type: relatedType,
        related_id: relatedId,
      })
    } catch (err) {
      notifyApiError(err)
      return submitFailure(err)
    }

    // Logging can settle an alert's Task on this record (the API closes it):
    // re-read the open ones already on screen.
    if (tasksStore.forRelated(relatedType, relatedId).some(task => task.status === 'pending')) {
      tasksStore.fetchForRelated(relatedType, relatedId).catch(() => {})
    }

    // A new Lead's first call, email or meeting moved its status on.
    const details = saved.lead_status
      ? { description: t('crm.components.addActivityModal.leadMoved', { status: saved.lead_status }) }
      : {}

    if (!payload.followUp) {
      success(successMessage, undefined, details)
      return true
    }

    try {
      await tasksStore.add({
        related_type: relatedType,
        related_id: relatedId,
        title: payload.followUp.title,
        description: '',
        due_date: payload.followUp.due_date,
        priority: 'medium',
        assigned_to: userStore.id || null,
      })
      success(t('crm.components.addActivityModal.loggedWithFollowUp'), undefined, details)
    } catch {
      error(t('crm.components.addActivityModal.followUpFailed'))
    }
    return true
  }

  return { logActivity }
}

// The one-line label of an activity: its subject (older activities, and
// the API's own stage/status-change entries), else the note's first line.
const HEADLINE_MAX = 80
export const activityHeadline = (activity: { subject?: string | null, notes?: string | null }): string => {
  const subject = activity.subject?.trim()
  if (subject) return subject
  const line = plainText(activity.notes).trim().split('\n')[0]?.trim() ?? ''
  return line.length > HEADLINE_MAX ? `${line.slice(0, HEADLINE_MAX - 1)}…` : line
}

// What CrmActivityComposer and CrmAddActivityModal share: the date a new
// activity defaults to, how a picked date becomes created_at, and the
// follow-up task's defaults.
const FOLLOW_UP_DUE_DAYS = 3
export const useActivityFormDefaults = () => {
  const { t } = useI18n()
  const { toDateInputValue } = useFormatter()

  const today = () => toDateInputValue(new Date())
  const followUpDueDate = () => toDateInputValue(addDays(new Date(), FOLLOW_UP_DUE_DAYS))
  // "Follow up: <the note's first line>".
  const followUpTitleFor = (notes: string) =>
    t('crm.components.addActivityModal.followUpTitleDefault', { subject: activityHeadline({ notes }) }).trim()
  // A date input only carries a calendar day, and `new Date('YYYY-MM-DD')`
  // is 00:00 UTC; 07:00 in Bangkok. Today means "just now", so it gets the
  // current time; a backdated day gets local noon, "sometime that day".
  const toCreatedAt = (value: string) =>
    (value === today() ? new Date() : dateOnlyToLocalNoon(value)).toISOString()

  return { today, followUpDueDate, followUpTitleFor, toCreatedAt }
}
