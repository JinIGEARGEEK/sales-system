<template>
  <CrmListPage page-key="marketing-calendar" :title="t('marketing.calendar.heading')" :description="t('marketing.calendar.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <UButton color="neutral" variant="outline" size="sm" icon="material-symbols:chevron-left" :aria-label="t('marketing.calendar.previous')" data-cy="calendar-previous" @click="() => { month = shiftMonth(month, -1) }" />
      <h3 class="min-w-40 text-center text-base font-medium" aria-live="polite" data-cy="calendar-month">{{ monthName(month) }}</h3>
      <UButton color="neutral" variant="outline" size="sm" icon="material-symbols:chevron-right" :aria-label="t('marketing.calendar.next')" data-cy="calendar-next" @click="() => { month = shiftMonth(month, 1) }" />
      <UButton v-if="month !== thisMonth" color="neutral" variant="ghost" size="sm" :label="t('marketing.calendar.today')" @click="() => { month = thisMonth }" />
      <ul class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-dark-gray) sm:ml-auto">
        <li v-for="status in (['scheduled', 'posted', 'failed'] as const)" :key="status" class="flex items-center gap-1">
          <UIcon :name="POST_STATUS_ICONS[status]" class="size-4" :class="POST_STATUS_CLASSES[status]" aria-hidden="true" />{{ t(`marketing.postStatus.${status}`) }}
        </li>
      </ul>
    </div>

    <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <USkeleton v-if="loading" class="h-96 w-full rounded-lg" />
      <!-- A phone lists only the days with posts. -->
      <div v-else-if="isPhone" class="rounded-lg border border-(--color-card-border) bg-white p-3" data-cy="calendar-list">
        <p v-if="monthEntries.length === 0" class="py-6 text-center text-sm text-(--color-gray)">{{ t('marketing.calendar.empty') }}</p>
        <section v-for="day in listDays" :key="day.day" class="border-b border-(--color-light-gray-2) py-2 last:border-none">
          <h4 class="mb-1 text-xs" :class="day.day === today ? 'text-(--color-primary)' : 'text-(--color-gray)'">{{ weekdayDay(day.day) }}</h4>
          <MarketingCalendarEntry v-for="entry in day.entries" :key="entry.key" :entry="entry" @open="card => dialogs?.openCard(card)" />
        </section>
      </div>
      <div v-else class="overflow-hidden rounded-lg border border-(--color-card-border) bg-white" data-cy="calendar-grid">
        <div class="grid grid-cols-7 border-b border-(--color-card-border) bg-(--color-light-gray-1) text-center text-xs text-(--color-dark-gray)">
          <span v-for="weekday in 7" :key="weekday" class="py-1.5">{{ weekdayName(weekday - 1) }}</span>
        </div>
        <div class="grid grid-cols-7">
          <div
            v-for="cell in grid"
            :key="cell.day"
            class="flex min-h-28 min-w-0 flex-col gap-1 border-r border-b border-(--color-light-gray-2) p-1.5 [&:nth-child(7n)]:border-r-0"
            :class="{ 'bg-(--color-light-gray-1)/60': !cell.inMonth }"
            :data-cy="`calendar-day-${cell.day}`"
          >
            <span
              class="flex size-6 items-center justify-center self-start rounded-full text-xs"
              :class="cell.day === today ? 'bg-(--color-primary) text-white' : cell.inMonth ? 'text-(--color-black)' : 'text-(--color-gray)'"
              :aria-label="weekdayDay(cell.day)"
              :aria-current="cell.day === today ? 'date' : undefined"
            >{{ Number(cell.day.slice(8)) }}</span>
            <MarketingCalendarEntry v-for="entry in entriesOf(cell.day)" :key="entry.key" :entry="entry" compact @open="card => dialogs?.openCard(card)" />
          </div>
        </div>
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.calendar.upcoming')">
          <p v-if="upcoming.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.calendar.upcomingEmpty') }}</p>
          <ul v-else class="flex flex-col gap-1" data-cy="calendar-upcoming">
            <li v-for="entry in upcoming" :key="entry.key"><MarketingCalendarEntry :entry="entry" with-date @open="card => dialogs?.openCard(card)" /></li>
          </ul>
        </MarketingPanel>
        <MarketingPanel :title="t('marketing.calendar.byChannel')" :hint="monthName(month)">
          <ul class="flex flex-col gap-2 text-sm">
            <li v-for="row in channelCounts" :key="row.channel" class="flex items-center justify-between gap-2"><MarketingChannelLabel :channel="row.channel" /><span class="tabular-nums">{{ t('marketing.common.posts', { count: row.count }, row.count) }}</span></li>
          </ul>
        </MarketingPanel>
      </div>
    </div>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" @changed="loadUpcoming" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { POST_STATUS_CLASSES, POST_STATUS_ICONS } from '~/constants/marketing'
import { MARKETING_CONTENT_ROLES, MARKETING_ROLES } from '~/constants/roles'

const { t } = useI18n()
useHead({ title: t('marketing.calendar.pageTitle') })

const UPCOMING = 5

const { canAccess, guardMounted } = usePageAccess(...MARKETING_CONTENT_ROLES)
const { hasRole } = useRole()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const { monthName, weekdayDay, weekdayName } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const teamMembersStore = useTeamMembersStore()
const isPhone = usePhoneBoard()
const dialogs = useTemplateRef('dialogs')

const today = toDateInputValue(new Date())
const thisMonth = today.slice(0, 7)
const queryMonth = useQuerySyncedRef('month', thisMonth)
const month = computed({
  get: () => (/^\d{4}-(0[1-9]|1[0-2])$/.test(queryMonth.value) ? queryMonth.value : thisMonth),
  set: (value) => { queryMonth.value = value },
})
const grid = computed(() => monthGrid(month.value))

const entries = computed(() => contentCalendarEntries(contentStore.items))
const monthEntries = computed(() => entries.value.filter(entry => entry.date.startsWith(month.value)))
const byDay = computed(() => {
  const days = new Map<string, ContentCalendarEntry[]>()
  for (const entry of entries.value) days.set(entry.date, [...(days.get(entry.date) ?? []), entry])
  return days
})
const entriesOf = (day: string) => byDay.value.get(day) ?? []
const listDays = computed(() => grid.value.filter(cell => cell.inMonth && entriesOf(cell.day).length).map(cell => ({ day: cell.day, entries: entriesOf(cell.day) })))
const channelCounts = computed(() => SOCIAL_CHANNELS.map(channel => ({
  channel,
  count: monthEntries.value.reduce((sum, entry) => sum + entry.posts.filter(post => post.channel === channel).length, 0),
})))

const loading = ref(true)
let seq = 0
const load = async () => {
  const current = ++seq
  try {
    const cards = await contentStore.fetchAll({ post_from: grid.value[0]!.day, post_to: grid.value.at(-1)!.day })
    if (current === seq) contentStore.items = cards
  } catch (err) {
    if (current === seq) notifyApiError(err, load)
  } finally {
    if (current === seq) loading.value = false
  }
}
watch(month, load)

// What goes out next, whichever month is open.
const upcomingCards = ref<ContentCard[]>([])
const loadUpcoming = async () => {
  upcomingCards.value = await contentStore.fetchAll({ post_from: today, stage: 'scheduled' }).catch(() => upcomingCards.value)
}
const upcoming = computed(() => contentCalendarEntries(upcomingCards.value).filter(entry => entry.status === 'scheduled' && entry.date >= today).slice(0, UPCOMING))

guardMounted(() => {
  teamMembersStore.fetchAll().catch(notifyApiError)
  load()
  loadUpcoming()
})

const headerActions = computed<CrmHeaderAction[]>(() => (hasRole(...MARKETING_ROLES)
  ? [{ key: 'schedule', label: t('marketing.calendar.schedule'), icon: 'material-symbols:schedule-send-outline', primary: true, dataCy: 'calendar-schedule', to: '/marketing/scheduler' }]
  : []))
</script>
