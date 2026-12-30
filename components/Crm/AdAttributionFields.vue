<template>
  <!-- Ad attribution (2026-12-05) on the Potential Customer / Lead / Deal
  forms: which ad campaign or post the record came from, plus the raw UTM
  tags and click id in a collapsible group. Spans the form grid's two columns. -->
  <div class="grid grid-cols-1 gap-3 rounded-lg border border-(--color-light-gray-2) p-3 md:col-span-2 md:grid-cols-2" data-cy="ad-attribution-fields">
    <div>
      <InputSelect
        :model-value="selectValue"
        :options="campaignOptions"
        :label="t('crm.adCampaigns.attribution.adCampaign')"
        :loading="loading"
        name="ad_campaign_id"
        data-cy="ad-attribution-campaign"
        @update:model-value="onCampaign"
      />
      <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.adCampaigns.attribution.hint') }}</p>
      <!-- The API re-links on every save while utm_campaign matches a
      campaign, so "not from an ad" alone doesn't stick. -->
      <p v-if="modelValue.ad_campaign_id === null && modelValue.utm_campaign.trim() && !fromPostLink" class="mt-1 text-xs text-(--color-gray)" data-cy="ad-attribution-autolink-note">
        {{ t('crm.adCampaigns.attribution.autoLinkNote') }}
      </p>
    </div>
    <div>
      <InputAsyncSelect
        :model-value="modelValue.content_card_id ?? NO_POST"
        :search="searchPosts"
        :resolve-selected="resolvePost"
        :label="t('crm.adCampaigns.attribution.post')"
        name="content_card_id"
        data-cy="ad-attribution-post"
        @update:model-value="value => update('content_card_id', Number(value) || null)"
      />
      <p class="mt-1 text-xs text-(--color-gray)">{{ t(modelValue.content_card_id === null && fromPostLink ? 'crm.adCampaigns.attribution.postAutoLinkNote' : 'crm.adCampaigns.attribution.postHint') }}</p>
    </div>

    <div class="md:col-span-2">
      <UButton
        variant="link"
        color="neutral"
        class="p-0"
        :icon="trackingOpen ? 'material-symbols:expand-less' : 'material-symbols:expand-more'"
        :label="t('crm.adCampaigns.attribution.tracking')"
        :aria-expanded="trackingOpen"
        aria-controls="ad-attribution-tracking"
        data-cy="ad-attribution-toggle"
        @click="toggleTracking"
      />
    </div>
    <div v-show="trackingOpen" id="ad-attribution-tracking" class="grid grid-cols-1 gap-3 md:col-span-2 md:grid-cols-2">
      <p class="text-xs text-(--color-gray) md:col-span-2">{{ t('crm.adCampaigns.attribution.trackingHint') }}</p>
      <InputText
        v-for="key in AD_TRACKING_KEYS"
        :key="key"
        :model-value="modelValue[key]"
        :label="t(`crm.adCampaigns.attribution.fields.${key}`)"
        :placeholder="t(`crm.adCampaigns.attribution.placeholders.${key}`)"
        :name="key"
        :rules="`max:${AD_ATTRIBUTION_MAX_LENGTH}`"
        :data-cy="`ad-attribution-${key}`"
        @update:model-value="update(key, String($event ?? ''))"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const adCampaignsStore = useAdCampaignsStore()

const props = defineProps<{
  modelValue: AdAttributionFields
}>()

const emit = defineEmits<{
  'update:modelValue': [value: AdAttributionFields]
}>()

// The select can't hold null/'' as an item value, so "not from an ad" is
// its own option.
const NONE = 'none'

const loading = ref(false)
onMounted(() => {
  if (adCampaignsStore.allLoaded) return
  loading.value = true
  // A role without read access (Operation on a direct link) gets a 403:
  // the picker just stays empty.
  adCampaignsStore.ensureLoaded()
    .catch((err) => { if (getApiErrorStatus(err) !== 403) notifyApiError(err) })
    .finally(() => { loading.value = false })
})

// Open when the record already has tags, so they're seen; else folded away.
const trackingOpen = ref(hasAdTracking(props.modelValue))
const toggleTracking = () => { trackingOpen.value = !trackingOpen.value }
watch(() => hasAdTracking(props.modelValue), (has) => {
  if (has) trackingOpen.value = true
})

// Running campaigns, plus the record's current one when it has since ended
// or been deleted, so opening a record never blanks its link.
const campaignOptions = computed<Select[]>(() => {
  const current = props.modelValue.ad_campaign_id
  const options: Select[] = [
    { label: t('crm.adCampaigns.attribution.none'), value: NONE },
    ...adCampaignsStore.activeOptions.map(option => ({ ...option, value: String(option.value) })),
  ]
  if (current !== null && !options.some(option => option.value === String(current))) {
    const campaign = adCampaignsStore.items.find(c => c.id === current)
    options.push({
      label: campaign ? t('crm.adCampaigns.attribution.ended', { name: campaign.name }) : t('crm.adCampaigns.attribution.deleted'),
      value: String(current),
    })
  }
  return options
})

// The post picker searches the API (a year of posts is a long list); its
// first row clears the pick.
const NO_POST = 0
const salesStore = useMarketingSalesStore()
const noPost = computed<Select>(() => ({ label: t('crm.adCampaigns.attribution.noPost'), value: NO_POST }))
const fetchPosts = async (params: { q?: string, include?: number }): Promise<Select[]> => {
  try {
    return (await salesStore.fetchPostOptions(params)).map(post => ({ label: post.title, value: post.id }))
  } catch (err) {
    // As above: no read access just means nothing to pick.
    if (getApiErrorStatus(err) === 403) return []
    throw err
  }
}
const searchPosts = async (term: string) => [...(term ? [] : [noPost.value]), ...await fetchPosts({ q: term || undefined })]
const resolvePost = async (id: number) =>
  (id === NO_POST ? noPost.value : (await fetchPosts({ include: id })).find(option => option.value === id) ?? { label: `#${id}`, value: id })
const fromPostLink = computed(() => isContentLinkTag(props.modelValue.utm_campaign))

const selectValue = computed(() => (props.modelValue.ad_campaign_id === null ? NONE : String(props.modelValue.ad_campaign_id)))

const update = <K extends AdAttributionKey>(key: K, value: AdAttributionFields[K]) => {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

const onCampaign = (value: string | number | null) => {
  update('ad_campaign_id', value === null || value === NONE || value === '' ? null : Number(value))
}
</script>
