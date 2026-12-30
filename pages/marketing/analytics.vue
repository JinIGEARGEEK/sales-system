<template>
  <CrmListPage page-key="marketing-analytics" :title="t('marketing.analytics.heading')" :description="t('marketing.analytics.subheading')" :actions="headerActions" :can-access="canAccess">
    <MarketingResultsDue class="mb-4" :count="insights?.work?.results_due ?? 0" />
    <CrmStatusPill v-model="channel" class="mb-4" :options="channelOptions" :aria-label="t('marketing.fields.channel')" data-cy="marketing-channel-pill" />

    <div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="marketing-analytics-tiles">
      <CrmStatCard v-for="tile in tiles" :key="tile.key" :label="t(`marketing.fields.${tile.key}`)" :icon="tile.icon" icon-class="text-(--color-dark-gray)" reserve-hint-space>
        {{ count(selected?.current[tile.key]) }}
        <template #hint>
          <DashboardDelta v-if="typeof selected?.current[tile.key] === 'number'" :delta="delta(selected?.current[tile.key], selected?.previous[tile.key])" kind="percent" />
          <template v-else>{{ t('marketing.common.notRecorded') }}</template>
        </template>
      </CrmStatCard>
    </div>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0">
        <h3 class="mb-1 text-base font-medium">{{ t('marketing.analytics.postsTitle', { channel: channelLabel(channel) }) }}</h3>
        <p class="mb-2 text-xs text-(--color-gray)" data-cy="marketing-normal">
          {{ selected?.normal_views ? t('marketing.analytics.normalIs', { views: count(selected.normal_views) }) : t('marketing.analytics.normalNone') }}
        </p>
        <TableData
          :columns="columns"
          :rows="rows"
          :loading="loading && !insights"
          :total="rows.length"
          :total-page="1"
          :per-page="Math.max(rows.length, 10)"
          :empty-title="t('marketing.analytics.emptyTitle')"
          :empty-description="t('marketing.analytics.emptyDescription')"
          empty-icon="material-symbols:query-stats"
          :empty-action-label="t('marketing.results.addPost')"
          data-cy="marketing-posts-table"
          @empty-action="dialogs?.openPost()"
          @edit="row => dialogs?.openPost(postById(row.id))"
          @delete="row => { const post = postById(row.id); if (post) dialogs?.deletePost(post) }"
        >
          <template #cell-normal="{ row }">
            <MarketingTimesNormal :times="(row.times_normal as number | null)" />
          </template>
        </TableData>
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <MarketingActionCard
          v-if="weakest"
          :label="t('marketing.analytics.fixFirst')"
          :title="weakest.title"
          :body="t('marketing.analytics.fixFirstBody', { views: count(weakest.views), normal: count(selected?.normal_views), percent: Math.round((1 - (weakest.times_normal ?? 1)) * 100) })"
          :action-label="t('marketing.analytics.fixFirstButton')"
          to="/marketing/hooks"
        />
        <MarketingPanel :title="t('marketing.analytics.formats')" :hint="t('marketing.analytics.formatsHint')">
          <p v-if="formats.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.common.notEnough') }}</p>
          <div v-else class="flex flex-col gap-2.5" data-cy="marketing-formats">
            <MarketingBarRow
              v-for="format in formats"
              :key="format.format"
              :label="formatLabel(format.format)"
              :value="format.median_views"
              :max="formatMax"
              :mark="selected?.normal_views"
              :title="t('marketing.analytics.formatPosts', { count: format.posts }, format.posts)"
            >
              {{ count(format.median_views) }}
            </MarketingBarRow>
            <p class="flex items-center gap-1.5 text-xs text-(--color-gray)">
              <span class="h-3 border-l-2 border-(--color-dark-gray)" aria-hidden="true" />{{ t('marketing.analytics.normalMark', { views: count(selected?.normal_views) }) }}
            </p>
          </div>
        </MarketingPanel>
        <MarketingPanel :title="t('marketing.overview.bestDay')" :hint="t('marketing.overview.bestDayHint', { channel: channelLabel(channel) })">
          <p v-if="!insights || insights.best_weekday === null" class="text-sm text-(--color-gray)">{{ t('marketing.common.notEnough') }}</p>
          <MarketingWeekdayBars v-else :weekdays="insights.weekdays" :best="insights.best_weekday" />
        </MarketingPanel>
        <MarketingContentLeads v-if="canAccess" />
      </div>
    </div>

    <template #modals>
      <MarketingResultsDialogs ref="dialogs" :channel="channel" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { MARKETING_ROLES } from '~/constants/roles'

// The numbers still to be added, which posts beat the channel's normal, which
// fell short and what to fix first, and which posts brought in Leads. Normal is the median views of its posts of the last 30 days.
const { t } = useI18n()
useHead({ title: t('marketing.analytics.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { channelLabel, formatLabel, count, shortDay } = useMarketingLabels()
const { channel, channelOptions, insights, loading, load, selected, posts, delta } = useMarketingInsights()
const dialogs = useTemplateRef('dialogs')

provideStatCardLoading(computed(() => loading.value && !insights.value))
guardMounted(load)

const tiles = [
  { key: 'views', icon: 'material-symbols:visibility-outline' },
  { key: 'engagements', icon: 'material-symbols:favorite-outline' },
  { key: 'shares', icon: 'material-symbols:share-outline' },
  { key: 'new_followers', icon: 'material-symbols:person-add-outline' },
] as const

const postById = (id: unknown) => posts.value.find(post => post.id === id) ?? null
const rows = computed(() => posts.value.map(post => ({
  ...post,
  subtitle: [formatLabel(post.format), shortDay(post.posted_on)].join(' · '),
  formatText: formatLabel(post.format),
  postedText: shortDay(post.posted_on),
  viewsText: count(post.views),
  savesText: count(post.saves),
  sharesText: count(post.shares),
})))

const columns = computed<TableDataColumn[]>(() => [
  { label: t('marketing.fields.title'), align: 'left', field: 'title', mobile: 'title' },
  { label: t('marketing.fields.format'), align: 'left', field: 'formatText', fit: true, mobile: 'subtitle' },
  { label: t('marketing.fields.posted_on'), align: 'left', field: 'postedText', fit: true, mobile: 'subtitle' },
  { label: t('marketing.fields.views'), align: 'right', field: 'viewsText', fit: true, mobile: 'meta' },
  { label: t('marketing.fields.saves'), align: 'right', field: 'savesText', fit: true, mobile: 'meta' },
  { label: t('marketing.fields.shares'), align: 'right', field: 'sharesText', fit: true, mobile: 'meta' },
  { label: t('marketing.analytics.againstNormal'), align: 'left', field: 'normal', fit: true, mobile: 'chip' },
  {
    label: t('marketing.common.actions'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('marketing.common.edit'), emitName: 'edit', isBorderBottom: true },
      { label: t('marketing.common.delete'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])

// The post furthest below normal, only when one is.
const weakest = computed(() => {
  const below = posts.value.filter(post => post.times_normal !== null && post.times_normal < 1)
  return below.sort((a, b) => a.times_normal! - b.times_normal!)[0] ?? null
})
const formats = computed(() => insights.value?.formats ?? [])
const formatMax = computed(() => Math.max(selected.value?.normal_views ?? 0, ...formats.value.map(format => format.median_views)))

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'import', label: t('marketing.results.import'), icon: 'material-symbols:upload-file-outline', dataCy: 'marketing-import', onSelect: () => dialogs.value?.openImport() },
  { key: 'stat', label: t('marketing.results.addStat'), icon: 'material-symbols:edit-calendar-outline', dataCy: 'marketing-add-stat', onSelect: () => dialogs.value?.openStat() },
  { key: 'post', label: t('marketing.results.addPost'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'marketing-add-post', onSelect: () => dialogs.value?.openPost() },
])
</script>
