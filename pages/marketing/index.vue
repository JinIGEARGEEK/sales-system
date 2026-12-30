<template>
  <CrmListPage page-key="marketing-overview" :title="t('marketing.overview.heading')" :description="periodText" :actions="headerActions" :can-access="canAccess">
    <!-- Phones read the action before the charts; from lg it heads the right column. -->
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_auto_1fr]">
      <div class="grid grid-cols-2 gap-3 lg:col-span-2 xl:grid-cols-4" data-cy="marketing-overview-tiles">
        <CrmStatCard
          v-for="row in tiles"
          :key="row.channel"
          :label="t('marketing.overview.viewsOn', { channel: channelLabel(row.channel) })"
          :icon="SOCIAL_CHANNEL_ICONS[row.channel]"
          icon-class="text-(--color-dark-gray)"
          reserve-hint-space
        >
          <span :data-cy="`marketing-views-${row.channel}`">{{ count(row.current.views) }}</span>
          <template #hint>
            <DashboardDelta v-if="row.current.views !== null" :delta="delta(row.current.views, row.previous.views)" kind="percent" />
            <template v-else>{{ t('marketing.common.notRecorded') }}</template>
          </template>
        </CrmStatCard>
      </div>

      <div v-if="canViewMyDay" class="min-w-0 lg:col-span-2 lg:row-start-2">
        <DashboardMyDay class="mb-0!" v-bind="myDay" />
      </div>

      <div class="lg:col-start-2 lg:row-start-3">
        <USkeleton v-if="!action" class="h-40 w-full rounded-lg" />
        <MarketingActionCard v-else :title="action.title" :body="action.body" :action-label="action.actionLabel" :to="action.to" @action="onAction" />
      </div>

      <!-- `contents` on phones, so Posts in 30 days can go last there. -->
      <div class="min-w-0 gap-4 max-lg:contents lg:col-start-1 lg:row-span-2 lg:row-start-3 lg:flex lg:flex-col">
        <MarketingPanel class="min-w-0" :title="t('marketing.overview.dailyViews')" :hint="t('marketing.overview.dailyViewsHint')">
          <template #actions>
            <CrmStatusPill v-model="channel" :options="channelOptions" :aria-label="t('marketing.fields.channel')" data-cy="marketing-channel-pill" />
          </template>
          <USkeleton v-if="!insights" class="h-52 w-full" />
          <TableEmpty
            v-else-if="!hasDaily"
            icon="material-symbols:monitoring"
            :title="t('marketing.overview.noDaily', { channel: channelLabel(channel) })"
            :description="t('marketing.overview.noDailyHint')"
            :action-label="t('marketing.results.addStat')"
            @action="dialogs?.openStat()"
          />
          <MarketingDailyViewsChart v-else :daily="insights.daily" :channel="channel" />
        </MarketingPanel>

        <MarketingPanel class="min-w-0" :title="t('marketing.overview.topPosts')" :hint="t('marketing.overview.topPostsHint', { channel: channelLabel(channel) })">
          <template #actions>
            <UButton variant="link" size="sm" class="p-0" trailing-icon="material-symbols:arrow-forward-rounded" :label="t('marketing.overview.allPosts')" :to="{ path: '/marketing/analytics', query: { channel } }" />
          </template>
          <div v-if="!insights" class="flex flex-col gap-2"><USkeleton v-for="n in 3" :key="n" class="h-10 w-full" /></div>
          <p v-else-if="topPosts.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('marketing.overview.noPosts') }}</p>
          <ol v-else class="divide-y divide-(--color-light-gray-2)" data-cy="marketing-top-posts">
            <li v-for="post in topPosts" :key="post.id" class="flex items-center justify-between gap-3 py-2 text-sm">
              <span class="min-w-0">
                <span class="line-clamp-1">{{ post.title }}</span>
                <span class="text-xs text-(--color-gray)">{{ [formatLabel(post.format), shortDay(post.posted_on)].join(' · ') }}</span>
              </span>
              <span class="flex shrink-0 flex-col items-end gap-0.5">
                <span class="tabular-nums">{{ t('marketing.common.views', { count: count(post.views) }) }}</span>
                <MarketingTimesNormal :times="post.times_normal" />
              </span>
            </li>
          </ol>
        </MarketingPanel>

        <MarketingPanel class="min-w-0 max-lg:order-last" :title="t('marketing.overview.posts30')" :hint="t('marketing.overview.posts30Hint')">
          <USkeleton v-if="!insights" class="h-24 w-full" />
          <ul v-else class="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2" data-cy="marketing-posts-30d">
            <li v-for="row in insights.channels" :key="row.channel" class="flex items-center justify-between gap-2">
              <span class="min-w-0">
                <MarketingChannelLabel :channel="row.channel" />
                <span class="block pl-5.5 text-xs text-(--color-gray)">{{ t('marketing.overview.followers', { count: count(row.followers) }) }}</span>
              </span>
              <span class="tabular-nums" :title="row.last_post_on ? t('marketing.overview.lastPost', { date: shortDay(row.last_post_on) }) : undefined">{{ t('marketing.common.posts', { count: row.posts_30d }, row.posts_30d) }}</span>
            </li>
          </ul>
        </MarketingPanel>
      </div>

      <div class="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-4">
        <MarketingPanel :title="t('marketing.overview.work')">
          <USkeleton v-if="!insights" class="h-28 w-full" />
          <p v-else-if="workRows.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.overview.workNone') }}</p>
          <ul v-else class="-mx-2 flex flex-col" data-cy="marketing-work">
            <li v-for="row in workRows" :key="row.key">
              <NuxtLink :to="row.to" class="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-(--color-light-gray-1)">
                <span>{{ row.label }}</span>
                <UBadge :color="row.bad ? 'error' : 'neutral'" variant="subtle" size="sm">{{ row.value }}</UBadge>
              </NuxtLink>
            </li>
          </ul>
        </MarketingPanel>

        <MarketingPanel :title="t('marketing.overview.bestDay')" :hint="t('marketing.overview.bestDayHint', { channel: channelLabel(channel) })">
          <USkeleton v-if="!insights" class="h-28 w-full" />
          <p v-else-if="insights.best_weekday === null" class="text-sm text-(--color-gray)">{{ t('marketing.common.notEnough') }}</p>
          <template v-else>
            <p class="mb-2 text-sm">{{ t('marketing.overview.bestDayIs', { day: weekdayName(insights.best_weekday, 'long') }) }}</p>
            <MarketingWeekdayBars :weekdays="insights.weekdays" :best="insights.best_weekday" />
          </template>
        </MarketingPanel>
      </div>
    </div>

    <DashboardProspectSummary class="mt-6" :summary="prospectSummary" :loading="prospectSummaryLoading" />
    <MarketingHandover v-if="canAccess" />

    <template #modals>
      <MarketingResultsDialogs ref="dialogs" :channel="channel" />
      <MarketingContentDialogs ref="contentDialogs" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// Marketing's overview: what the last 7 full days brought, the viewer's own
// tasks, the one thing to do next (the API's rules), the content work waiting
// for someone, the Potential Customers it all leads to, and what became of
// the ones handed to Sales.
const { t } = useI18n()
useHead({ title: t('marketing.overview.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { channelLabel, formatLabel, count, shortDay, weekdayName } = useMarketingLabels()
const { channel, channelOptions, insights, posts, loading, load, delta, action, winnerDraft } = useMarketingInsights()
const dialogs = useTemplateRef('dialogs')
const contentDialogs = useTemplateRef('contentDialogs')
const { canViewMyDay, myDay } = useMyDay({ staleDeals: false })
const { prospectSummary, prospectSummaryLoading } = useProspectSummary(canAccess)

provideStatCardLoading(computed(() => loading.value && !insights.value))
guardMounted(load)

const periodText = computed(() => (insights.value
  ? t('marketing.overview.subheading', { from: shortDay(insights.value.period.from), to: shortDay(insights.value.period.to) })
  : t('marketing.overview.subheadingLoading')))

const NOTHING: MarketingTotals = { views: null, reach: null, engagements: null, shares: null, new_followers: null }
const tiles = computed(() => insights.value?.channels ?? SOCIAL_CHANNELS.map(value => ({ channel: value, current: NOTHING, previous: NOTHING })))
const hasDaily = computed(() => !!insights.value?.daily.some(day => day.views[channel.value] !== undefined))
const topPosts = computed(() => posts.value.slice(0, 5))

// Only what needs someone, the overdue and failed first.
const workRows = computed(() => {
  const work = insights.value?.work
  if (!work) return []
  return [
    { key: 'failed', value: work.failed_posts, to: '/marketing/to-post', bad: true },
    { key: 'toPost', value: work.posts_due ?? 0, to: '/marketing/to-post', bad: true },
    { key: 'overdue', value: work.overdue, to: '/marketing/content', bad: true },
    { key: 'scripts', value: work.scripts_to_approve, to: '/marketing/content', bad: false },
    { key: 'ideas', value: work.new_ideas, to: '/marketing/ideas', bad: false },
    { key: 'ready', value: work.ready_to_schedule, to: '/marketing/scheduler', bad: false },
    { key: 'results', value: work.results_due, to: '/marketing/analytics', bad: false },
  ].filter(row => row.value > 0).map(row => ({ ...row, label: t(`marketing.overview.workRows.${row.key}`) }))
})

const onAction = () => {
  if (action.value?.code === 'add_numbers') dialogs.value?.openImport()
  else if (winnerDraft.value) contentDialogs.value?.openAdd(winnerDraft.value)
}

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'import', label: t('marketing.results.import'), icon: 'material-symbols:upload-file-outline', dataCy: 'marketing-import', onSelect: () => dialogs.value?.openImport() },
  { key: 'stat', label: t('marketing.results.addStat'), icon: 'material-symbols:edit-calendar-outline', dataCy: 'marketing-add-stat', onSelect: () => dialogs.value?.openStat() },
  { key: 'post', label: t('marketing.results.addPost'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'marketing-add-post', onSelect: () => dialogs.value?.openPost() },
  { key: 'how', label: t('marketing.overview.howItWorks'), icon: 'material-symbols:account-tree-outline', to: '/marketing/how-it-works', overflow: true, dataCy: 'marketing-how-it-works' },
])
</script>
