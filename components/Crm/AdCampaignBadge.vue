<template>
  <!-- A record's ad campaign in its detail header: a link to the campaign
  (on the Ad campaigns page) for the roles that can open it, a plain badge
  for everyone else. -->
  <UTooltip v-if="campaignId && label" :text="t('crm.adCampaigns.attribution.badgeTooltip')">
    <NuxtLink v-if="canOpen" :to="link" data-cy="ad-campaign-badge">
      <UBadge size="sm" color="info" variant="subtle" icon="material-symbols:ads-click" class="hover:underline">
        {{ t('crm.adCampaigns.attribution.badge', { name: label }) }}
      </UBadge>
    </NuxtLink>
    <UBadge v-else size="sm" color="info" variant="subtle" icon="material-symbols:ads-click" data-cy="ad-campaign-badge">
      {{ t('crm.adCampaigns.attribution.badge', { name: label }) }}
    </UBadge>
  </UTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AD_CAMPAIGN_ROLES } from '~/constants/roles'

const { t } = useI18n()
const { hasRole } = useRole()
const adCampaignsStore = useAdCampaignsStore()

const props = defineProps<{
  campaignId: number | null | undefined
}>()

onMounted(() => {
  // Roles without read access (Production on a direct link) just get no badge.
  if (props.campaignId && !adCampaignsStore.allLoaded) adCampaignsStore.ensureLoaded().catch(() => {})
})

const campaign = computed(() => adCampaignsStore.items.find(c => c.id === props.campaignId))
// Nothing until the list has loaded; a campaign missing from it was deleted.
const label = computed(() => campaign.value?.name ?? (adCampaignsStore.allLoaded ? t('crm.adCampaigns.attribution.deleted') : ''))
const canOpen = computed(() => hasRole(...AD_CAMPAIGN_ROLES) && Boolean(campaign.value))
const link = computed(() => ({ path: '/crm/ad-campaigns', query: { search: campaign.value?.name ?? '' } }))
</script>
