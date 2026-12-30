<template>
  <CrmListPage page-key="marketing-how-it-works" :title="t('marketing.map.heading')" :description="t('marketing.map.subheading')" :can-access="canAccess">
    <ol class="grid grid-cols-1 gap-4 md:grid-cols-2" data-cy="marketing-map">
      <li v-for="(stage, index) in STAGES" :key="stage.key">
        <MarketingPanel class="h-full" :title="`${index + 1}. ${t(`marketing.map.${stage.key}.title`)}`" :hint="t(`marketing.map.${stage.key}.body`)">
          <ul class="-mx-2 flex flex-col">
            <li v-for="link in stage.links" :key="link.path">
              <NuxtLink :to="link.path" class="flex items-start gap-2.5 rounded-md px-2 py-2 hover:bg-(--color-light-gray-1)">
                <UIcon :name="link.icon" class="mt-0.5 size-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
                <span class="min-w-0"><span class="block text-sm">{{ t(`layout.nav.${link.nav}`) }}</span><span class="block text-xs text-(--color-gray)">{{ t(`marketing.map.links.${link.nav}`) }}</span></span>
              </NuxtLink>
            </li>
          </ul>
        </MarketingPanel>
      </li>
    </ol>
    <p class="mt-4 flex items-start gap-2 text-sm text-(--color-dark-gray)"><UIcon name="material-symbols:autorenew" class="mt-0.5 size-5 shrink-0" aria-hidden="true" />{{ t('marketing.map.loop') }}</p>
    <div class="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
      <MarketingPanel :title="t('marketing.map.bySelfTitle')">
        <ul class="flex list-disc flex-col gap-1 pl-5 text-sm"><li v-for="key in ['alerts', 'captions', 'repeats', 'sales']" :key="key">{{ t(`marketing.map.bySelf.${key}`) }}</li></ul>
      </MarketingPanel>
      <MarketingPanel :title="t('marketing.map.byHandTitle')">
        <ul class="flex list-disc flex-col gap-1 pl-5 text-sm"><li v-for="key in ['posting', 'results', 'research']" :key="key">{{ t(`marketing.map.byHand.${key}`) }}</li></ul>
      </MarketingPanel>
    </div>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

const { t } = useI18n()
useHead({ title: t('marketing.map.pageTitle') })
const { canAccess } = usePageAccess(...MARKETING_ROLES)

const STAGES = [
  { key: 'research', links: [
    { nav: 'marketingCompetitors', path: '/marketing/competitors', icon: 'material-symbols:visibility-outline' },
    { nav: 'marketingTrends', path: '/marketing/trends', icon: 'material-symbols:trending-up' },
  ] },
  { key: 'plan', links: [
    { nav: 'marketingIdeas', path: '/marketing/ideas', icon: 'material-symbols:lightbulb-outline' },
    { nav: 'marketingHooks', path: '/marketing/hooks', icon: 'material-symbols:format-quote-outline' },
    { nav: 'marketingContent', path: '/marketing/content', icon: 'material-symbols:view-kanban-outline' },
  ] },
  { key: 'publish', links: [
    { nav: 'marketingScheduler', path: '/marketing/scheduler', icon: 'material-symbols:schedule-send-outline' },
    { nav: 'marketingToPost', path: '/marketing/to-post', icon: 'material-symbols:send-outline' },
    { nav: 'marketingCalendar', path: '/marketing/calendar', icon: 'material-symbols:calendar-month-outline' },
    { nav: 'marketingAds', path: '/marketing/ads', icon: 'material-symbols:campaign' },
  ] },
  { key: 'measure', links: [
    { nav: 'marketingOverview', path: '/marketing', icon: 'material-symbols:monitoring' },
    { nav: 'marketingAnalytics', path: '/marketing/analytics', icon: 'material-symbols:query-stats' },
  ] },
]
</script>
