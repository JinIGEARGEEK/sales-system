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

// The default size limit of one campaign run. The real limit is Admin-set
// (AppSettings.campaign_max_targets, 1 to 5000; useCampaignMaxTargets).
export const CAMPAIGN_MAX_TARGETS = 200
// The range an Admin may set it to (the API 422s outside it).
export const CAMPAIGN_MAX_TARGETS_RANGE = { min: 1, max: 5000 } as const

// The list APIs' per_page ceiling: the wizard loads matches this many at a
// time, up to the run size limit.
export const CAMPAIGN_PAGE_SIZE = 200

// The Admin-set run size limit, CAMPAIGN_MAX_TARGETS until settings load.
export const useCampaignMaxTargets = () => {
  const appSettingsStore = useAppSettingsStore()
  const { notifyApiError } = useApiErrorNotifier()
  if (!appSettingsStore.settings) appSettingsStore.fetchAll().catch(notifyApiError)
  return computed(() => appSettingsStore.settings?.campaign_max_targets || CAMPAIGN_MAX_TARGETS)
}

// Loads list pages (CAMPAIGN_PAGE_SIZE each) until `limit` items or the
// last page. `total` is the full match count the API reported.
export const fetchUpTo = async <T>(
  fetchPage: (page: number, perPage: number) => Promise<{ items: T[], total?: number }>,
  limit: number,
): Promise<{ items: T[], total: number }> => {
  const items: T[] = []
  let total = 0
  for (let page = 1; items.length < limit; page++) {
    const result = await fetchPage(page, CAMPAIGN_PAGE_SIZE)
    items.push(...result.items)
    total = result.total ?? items.length
    if (result.items.length < CAMPAIGN_PAGE_SIZE || items.length >= total) break
  }
  return { items: items.slice(0, limit), total }
}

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
