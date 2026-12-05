import { useI18n } from 'vue-i18n'
import { PROJECT_CLOSE_ROLES } from '~/constants/roles'

// Closing a job (2026-12-05): a Project becomes Completed only through
// CrmCompleteProjectModal (a note + an evidence file → POST
// /projects/:id/complete). Shared by the Projects list, the Company's
// Projects tab and the Deal page. The Sales roles can close jobs too, so a
// team with no Production users isn't stuck.
export const useProjectClosure = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const { hasRole } = useRole()
  const projectsStore = useProjectsStore()

  const canClose = computed(() => hasRole(...PROJECT_CLOSE_ROLES))
  // Completed is final until reopened, and a Cancelled job isn't delivered.
  const isClosable = (project: Pick<Project, 'status'>) => project.status !== 'Completed' && project.status !== 'Cancelled'

  const open = ref(false)
  const closing = ref<Project | null>(null)
  const openClose = (project: Project) => {
    closing.value = project
    open.value = true
  }

  // Bind to the modal's @submit: a failure toasts and keeps it open.
  const onSubmit = async ({ note, file }: { note: string, file: File | null }): Promise<Project | SubmitFailure> => {
    try {
      const updated = await projectsStore.complete(closing.value!.id, note, file)
      success(t('crm.components.completeProjectModal.success'))
      return updated
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
      return submitFailure(err)
    }
  }

  return { canClose, isClosable, open, closing, openClose, onSubmit }
}
