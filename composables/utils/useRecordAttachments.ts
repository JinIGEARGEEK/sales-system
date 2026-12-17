import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

// The Files block of a record page (Deal, Lead, Company, Potential Customer,
// Quote): the record's attachments from `useAttachmentsStore`, a loading flag
// for the first fetch (CrmAttachmentList's `loading`), the Add dialog's open
// state, and the add/remove handlers. A handler toasts its own outcome and
// resolves false on failure so CrmAddAttachmentModal stays open (the
// useAwaitableSubmit contract). The page calls `load()` from its own mount
// hook, next to its other fetches. Call this composable above that hook:
// `guardMounted` (usePageAccess) runs its callback during setup, so a `load`
// destructured further down would still be in its temporal dead zone.
export const useRecordAttachments = (
  relatedType: AttachmentRelatedType,
  relatedId: number,
  // i18n keys of the two success toasts.
  messages: { addSuccess: string, removeSuccess: string },
) => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const { notifyApiError } = useApiErrorNotifier()
  const { hasRole } = useRole()
  const attachmentsStore = useAttachmentsStore()

  // Matches the backend's POST /attachments RBAC (salesPipelineRoles, Marketing
  // included since 2026-09-23, not Operation): internal/routes/routes.go.
  const canManage = computed(() => hasRole(...SALES_PIPELINE_ROLES))

  const attachments = computed(() => attachmentsStore.forRelated(relatedType, relatedId))
  const loading = ref(true)
  const addOpen = ref(false)

  const load = () => attachmentsStore.fetchForRelated(relatedType, relatedId)
    .catch(notifyApiError)
    .finally(() => { loading.value = false })

  const onAdd = async (payload: AttachmentFormSubmit) => {
    try {
      await attachmentsStore.addFromForm(relatedType, relatedId, payload)
      success(t(messages.addSuccess))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
      return false
    }
  }

  const onRemove = async (id: number) => {
    try {
      await attachmentsStore.remove(id)
      success(t(messages.removeSuccess))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }

  return { attachments, loading, addOpen, canManage, load, onAdd, onRemove }
}
