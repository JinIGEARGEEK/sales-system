import { useI18n } from 'vue-i18n'

// Ad attribution on Potential Customers, Leads and Deals (2026-12-05): the ad
// campaign and the post (content card) a record came from, plus the raw UTM
// tags/click id. The form side
// is CrmAdAttributionFields (v-model of an AdAttributionFields); these
// helpers hydrate it from a record and turn it back into the 8 keys a create
// or the detail form's PUT sends. Other writes (Kanban drags, one-field
// edits, full*UpdatePayload()) leave the keys out, which the API reads as
// "keep" (interfaces/crm.d.ts' AdAttributionFields).

// The API's limit on each string field (422 above it).
export const AD_ATTRIBUTION_MAX_LENGTH = 255

// The text keys, in the order the form shows them.
export const AD_TRACKING_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'click_id'] as const
export type AdTrackingKey = typeof AD_TRACKING_KEYS[number]

// Every attribution key: where a 422's `fields` can land on a form.
export const AD_ATTRIBUTION_FIELD_NAMES: AdAttributionKey[] = ['ad_campaign_id', 'content_card_id', ...AD_TRACKING_KEYS]

// Mirrors the API's AdPlatform values.
export const AD_PLATFORMS: AdPlatform[] = ['facebook', 'google', 'tiktok', 'line', 'linkedin', 'other']

export const emptyAdAttribution = (): AdAttributionFields => ({
  ad_campaign_id: null,
  content_card_id: null,
  utm_source: '',
  utm_medium: '',
  utm_campaign: '',
  utm_content: '',
  utm_term: '',
  click_id: '',
})

// Whether a record carries any attribution (a campaign, a post or a
// tracking tag).
export const hasAdAttribution = (value: AdAttributionFields): boolean =>
  value.ad_campaign_id !== null || value.content_card_id !== null || AD_TRACKING_KEYS.some(key => Boolean(value[key]?.trim()))

// A record's attribution as form values (missing keys from an older API
// build read as empty).
export const adAttributionOf = (record: Partial<AdAttributionFields> | null | undefined): AdAttributionFields => ({
  ad_campaign_id: record?.ad_campaign_id ?? null,
  content_card_id: record?.content_card_id ?? null,
  utm_source: record?.utm_source ?? '',
  utm_medium: record?.utm_medium ?? '',
  utm_campaign: record?.utm_campaign ?? '',
  utm_content: record?.utm_content ?? '',
  utm_term: record?.utm_term ?? '',
  click_id: record?.click_id ?? '',
})

// What a create/PUT sends: all 8 keys, strings trimmed ('' / null clear).
export const adAttributionPayload = (form: AdAttributionFields): AdAttributionFields => ({
  ad_campaign_id: form.ad_campaign_id ?? null,
  content_card_id: form.content_card_id ?? null,
  utm_source: form.utm_source.trim(),
  utm_medium: form.utm_medium.trim(),
  utm_campaign: form.utm_campaign.trim(),
  utm_content: form.utm_content.trim(),
  utm_term: form.utm_term.trim(),
  click_id: form.click_id.trim(),
})

export const hasAdTracking = (form: Partial<AdAttributionFields> | null | undefined) =>
  AD_TRACKING_KEYS.some(key => Boolean(form?.[key]))

// Platform labels in the UI language.
export const useAdPlatforms = () => {
  const { t } = useI18n()
  const platformLabel = (platform: AdPlatform | string) => t(`crm.adCampaigns.platforms.${platform}`)
  const platformOptions = computed<Select[]>(() => AD_PLATFORMS.map(value => ({ label: platformLabel(value), value })))
  return { platformLabel, platformOptions }
}
