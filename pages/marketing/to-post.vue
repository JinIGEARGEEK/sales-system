<template>
  <CrmListPage page-key="marketing-to-post" :title="t('marketing.toPost.heading')" :description="t('marketing.toPost.subheading')" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section class="min-w-0" :aria-label="t('marketing.toPost.now')">
        <h3 class="mb-2 text-base font-medium">{{ t('marketing.toPost.now') }}<template v-if="due.length"> ({{ dueCount }})</template></h3>
        <div v-if="loading" class="flex flex-col gap-3"><USkeleton v-for="n in 2" :key="n" class="h-40 w-full rounded-lg" /></div>
        <TableEmpty
          v-else-if="due.length === 0"
          icon="material-symbols:event-available-outline"
          :title="t('marketing.toPost.emptyTitle')"
          :description="upcoming[0] ? t('marketing.toPost.emptyNext', { title: upcoming[0].card.title, time: `${weekdayDay(upcoming[0].date)} ${upcoming[0].time}` }) : t('marketing.toPost.emptyNone')"
          :action-label="upcoming[0] ? undefined : t('marketing.calendar.schedule')"
          action-to="/marketing/scheduler"
        />
        <ul v-else class="flex flex-col gap-3" data-cy="to-post-list">
          <li v-for="row in due" :key="row.card.id"><MarketingToPostCard :card="row.card" :posts="row.posts" @open="card => dialogs?.openCard(card, 'posts')" /></li>
        </ul>
      </section>

      <MarketingPanel class="self-start" :title="t('marketing.toPost.next')" :hint="t('marketing.toPost.nextHint')">
        <p v-if="!loading && upcoming.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.calendar.upcomingEmpty') }}</p>
        <ul v-else class="flex flex-col gap-1" data-cy="to-post-upcoming">
          <li v-for="entry in visible" :key="entry.key"><MarketingCalendarEntry :entry="entry" with-date @open="card => dialogs?.openCard(card, 'posts')" /></li>
        </ul>
        <UButton v-if="hiddenCount > 0" class="mt-2 p-0" variant="link" size="sm" :label="expanded ? t('marketing.common.showLess') : t('marketing.common.showMore', { count: hiddenCount })" :aria-expanded="expanded" @click="toggle" />
      </MarketingPanel>
    </div>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// What has to be posted by hand now, with everything needed for it in one
// place; the "time to post" alert opens it.
const { t } = useI18n()
useHead({ title: t('marketing.toPost.pageTitle') })

const SHOWN = 8

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { notifyApiError } = useApiErrorNotifier()
const { weekdayDay } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const teamMembersStore = useTeamMembersStore()
const dialogs = useTemplateRef('dialogs')

// A page left open moves a post up when its time comes.
const now = ref(new Date())
const tick = setInterval(() => { now.value = new Date() }, 30_000)
onBeforeUnmount(() => clearInterval(tick))

const due = computed(() => contentStore.items
  .map(card => ({ card, posts: SOCIAL_CHANNELS.flatMap(channel => card.posts.filter(post => post.channel === channel && (post.status === 'failed' || (post.status === 'scheduled' && isSlotInPast(post, now.value))))) }))
  .filter(row => row.posts.length > 0)
  .sort((a, b) => Math.min(...a.posts.map(post => +postMoment(post))) - Math.min(...b.posts.map(post => +postMoment(post))) || a.card.id - b.card.id))
const dueCount = computed(() => due.value.reduce((sum, row) => sum + row.posts.length, 0))

const upcoming = computed(() => contentCalendarEntries(contentStore.items.map(card => ({
  ...card,
  posts: card.posts.filter(post => post.status === 'scheduled' && !isSlotInPast(post, now.value)),
}))))
const { visible, hiddenCount, expanded, toggle } = useShowMore(() => upcoming.value, SHOWN)

const loading = ref(true)
const load = async () => {
  try {
    contentStore.items = await contentStore.fetchAll({ open_posts: true })
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(() => {
  teamMembersStore.fetchAll().catch(notifyApiError)
  load()
})
</script>
