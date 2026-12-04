// Shared "Add to Campaign" plumbing (FR-CRM-112); every entry point
// (Companies/Leads/Contacts list bulk-select + row action, and each of
// their detail pages) needs the same open-modal-then-submit flow: hold the
// targets the modal was opened with, call campaignsStore.submitCampaignTasks,
// and toast create-vs-add success or a generic error. Centralized here
// rather than copy-pasted six times so a future change to that flow (e.g.
// error-handling behavior) only needs to happen once.
import { useI18n } from 'vue-i18n'

// Campaign types offered for a new campaign, in display order. Mirrors
// sales-system-api's models.ValidCampaignTypes; change both together.
// 'new_channel' isn't offered any more but older campaigns still carry it,
// so it keeps its label (crm.campaigns.index.type).
export const CAMPAIGN_TYPES: CampaignType[] = [
  'win_back', 'upsell', 'cross_sell', 'renewal', 're_engagement', 'lead_nurturing', 'promotion', 'event_follow_up',
]

// The type a new campaign starts on for each kind of target. Only a
// suggestion: every type stays selectable for any target (the API doesn't
// tie the two together).
export const CAMPAIGN_DEFAULT_TYPE: Record<CampaignTarget['type'], CampaignType> = {
  company: 'win_back',
  lead: 'lead_nurturing',
  contact: 're_engagement',
}

// The most people one campaign run takes: the list APIs' per_page ceiling,
// which is also as many as the wizard can load to pick from.
export const CAMPAIGN_MAX_TARGETS = 200

// The type filter's choices: every offered type, plus any retired one
// (new_channel) an existing campaign still has, so those stay findable.
export const campaignFilterTypes = (campaigns: Pick<Campaign, 'type'>[]): CampaignType[] => [
  ...CAMPAIGN_TYPES,
  ...new Set(campaigns.map(campaign => campaign.type).filter(type => !CAMPAIGN_TYPES.includes(type))),
]

export const useCampaignTargeting = (
  // i18n keys for the two possible outcomes; each caller's own
  // crm.<entity>.index.campaignCreateSuccess/campaignAddSuccess, both
  // taking {name, count}.
  successKeys: { create: string, add: string },
  // Called after a successful submit; e.g. a list page clearing its row
  // selection. Detail pages (single, always-the-same target) have nothing
  // to clear and can omit this.
  onSuccess?: () => void,
) => {
  const { t } = useI18n()
  const { success, error } = useNotify()
  const campaignsStore = useCampaignsStore()

  const createCampaignOpen = ref(false)
  const campaignTargets = ref<CampaignTarget[]>([])

  const openCampaignModal = (targets: CampaignTarget[]) => {
    campaignTargets.value = targets
    createCampaignOpen.value = true
  }

  // Resolves false on failure so CrmCreateCampaignModal stays open.
  const onSubmitCampaign = async (payload: CampaignTaskSetupSubmitPayload): Promise<boolean> => {
    try {
      const campaign = await campaignsStore.submitCampaignTasks(campaignTargets.value, payload)
      success(t(payload.mode === 'existing' ? successKeys.add : successKeys.create, { name: campaign.name, count: campaignSendableTargets(campaignTargets.value).length }))
      onSuccess?.()
      return true
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
      return false
    }
  }

  return { createCampaignOpen, campaignTargets, openCampaignModal, onSubmitCampaign }
}
