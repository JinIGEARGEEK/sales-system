import { useI18n } from 'vue-i18n'
import LeadDisqualifyModal from '~/components/Crm/LeadDisqualifyModal.vue'
import LeadNurtureModal from '~/components/Crm/LeadNurtureModal.vue'

// A reminder task for a parked (Nurturing) Lead.
export interface LeadRevisit {
  title: string
  due_date: Date
}

// What a status move needs besides the status itself.
export interface LeadStatusMoveAnswer {
  disqualifiedReason?: LeadDisqualifyReason
  revisit?: LeadRevisit | null
}

type LeadTarget = Pick<Lead, 'id' | 'name'> & { assigned_to?: number | null }

// Every path that changes a Lead's status one click at a time (the detail
// page's status stepper, the Leads list's inline status select, the Deals
// board's Lead lanes, the Overview Pipeline panel) asks the same questions
// first: a move into the Disqualified-flagged status asks why
// (CrmLeadDisqualifyModal, saved as disqualified_reason), a move into a
// parked status offers a "revisit later" task (CrmLeadNurtureModal). Both
// open through useOverlay, so callers don't place them.
export const useLeadStatusMove = () => {
  const { t } = useI18n()
  const overlay = useOverlay()
  const { success, error } = useNotify()
  const leadsStore = useLeadsStore()
  const leadStagesStore = useLeadStagesStore()
  const tasksStore = useTasksStore()

  // null: the user cancelled, so nothing should move.
  const ask = async (lead: LeadTarget, status: string): Promise<LeadStatusMoveAnswer | null> => {
    if (leadStagesStore.isDisqualifiedStage(status)) {
      const modal = overlay.create(LeadDisqualifyModal, { destroyOnClose: true, props: { name: lead.name, status } })
      const reason = await (modal.open().result as Promise<LeadDisqualifyReason | undefined>)
      return reason ? { disqualifiedReason: reason } : null
    }
    if (leadStagesStore.isParkedStage(status)) {
      const modal = overlay.create(LeadNurtureModal, { destroyOnClose: true, props: { name: lead.name, status } })
      const answer = await (modal.open().result as Promise<{ revisit: LeadRevisit | null } | undefined>)
      return answer ? { revisit: answer.revisit } : null
    }
    return {}
  }

  // After the status saved: the reminder task, owned by the Lead's owner.
  // A failure here doesn't undo the move; it says the task is missing.
  const addRevisitTask = async (lead: LeadTarget, revisit: LeadRevisit | null | undefined): Promise<boolean> => {
    if (!revisit) return false
    try {
      await tasksStore.add({
        related_type: 'lead',
        related_id: lead.id,
        title: revisit.title,
        description: '',
        due_date: revisit.due_date,
        priority: 'medium',
        assigned_to: lead.assigned_to ?? null,
      })
      return true
    } catch (err) {
      error(t('crm.leads.nurture.taskFailed', { message: getApiErrorMessage(err, t('global.genericError')) }))
      return false
    }
  }

  // Ask, move through PATCH /leads/:id/status, add the reminder, toast once.
  // Returns the updated Lead, or null when cancelled or the move failed
  // (toasted), so an optimistic caller knows to put the card back.
  const move = async (lead: LeadTarget, status: string, position?: number): Promise<Lead | null> => {
    const answer = await ask(lead, status)
    if (!answer) return null
    let updated: Lead
    try {
      updated = await leadsStore.updateStatus(lead.id, status, position, answer.disqualifiedReason)
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
      return null
    }
    const taskAdded = await addRevisitTask(lead, answer.revisit)
    success(
      t('crm.leads.index.statusUpdated', { name: lead.name, status }),
      undefined,
      taskAdded ? { description: t('crm.leads.nurture.taskAdded') } : {},
    )
    return updated
  }

  return { ask, addRevisitTask, move }
}
