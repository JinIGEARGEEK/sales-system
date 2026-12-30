<template>
  <!-- The top-bar bell (FR-CRM-032/034): the signed-in user's own in-app
  notifications (task due/overdue reminders and @mentions) with an unread
  badge, opening a slideover list. The company runs without SMTP, so this is
  where alerts reach people (api-system-spec.md §7.8). -->
  <div class="relative">
    <UChip :show="unreadCount > 0" :text="badgeText" color="error" size="3xl" inset>
      <UButton
        icon="material-symbols:notifications-outline"
        variant="ghost"
        color="neutral"
        size="sm"
        class="text-white hover:bg-white/10"
        :aria-label="unreadCount > 0 ? t('layout.notifications.triggerUnread', { count: unreadCount }) : t('layout.notifications.trigger')"
        data-cy="notification-bell"
        @click="() => { open = true }"
      />
    </UChip>

    <USlideover
      v-model:open="open"
      side="right"
      :title="t('layout.notifications.title')"
      :description="t('layout.notifications.description')"
    >
      <template #body>
        <div class="flex flex-col gap-3" data-cy="notification-panel">
          <div v-if="unreadCount > 0" class="flex justify-end">
            <UButton
              size="xs"
              variant="link"
              icon="material-symbols:done-all"
              :loading="markingAll"
              data-cy="notification-mark-all"
              @click="onMarkAllRead"
            >
              {{ t('layout.notifications.markAllRead') }}
            </UButton>
          </div>

          <div v-if="loading && !items.length" class="flex flex-col gap-3">
            <USkeleton v-for="n in 4" :key="n" class="h-14 w-full" />
          </div>

          <div v-else-if="loadFailed && !items.length" class="flex flex-col items-center gap-2 py-8 text-center text-sm text-(--color-gray)">
            <span>{{ t('layout.notifications.loadFailed') }}</span>
            <UButton size="xs" variant="outline" color="neutral" @click="loadFirstPage">
              {{ t('global.retry') }}
            </UButton>
          </div>

          <TableEmpty
            v-else-if="!items.length"
            icon="material-symbols:notifications-off-outline"
            :title="t('layout.notifications.emptyTitle')"
            :description="t('layout.notifications.emptyDescription')"
          />

          <ul v-else class="flex flex-col gap-1">
            <li v-for="item in items" :key="item.id">
              <NuxtLink
                :to="inAppNotificationPath(item)"
                class="flex gap-3 rounded-lg p-2 transition-colors hover:bg-(--color-light-gray-1)"
                :class="{ 'bg-(--color-primary-bg)/50': !item.read_at }"
                data-cy="notification-item"
                :data-unread="!item.read_at || undefined"
                @click="onOpenItem(item)"
              >
                <div class="flex size-8 shrink-0 items-center justify-center rounded-full bg-(--color-primary-bg)">
                  <UIcon :name="inAppNotificationIcon(item.kind)" class="size-4" :class="item.kind === 'task_overdue' || item.kind === 'content_card_overdue' ? 'text-(--color-danger-text)' : 'text-(--color-primary)'" />
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-sm" :class="{ 'font-medium': !item.read_at }">{{ headline(item) }}</p>
                  <p v-if="item.related_name && item.kind !== 'content_results_due'" class="truncate text-xs text-(--color-gray)">{{ item.related_name }}</p>
                  <p v-if="item.data" class="text-xs text-(--color-gray)" data-cy="notification-digest">{{ digestFigures(item.data) }}</p>
                  <p v-if="BODY_KINDS.includes(item.kind) && item.body" class="line-clamp-2 text-xs text-(--color-gray)">{{ plainText(item.body) }}</p>
                  <p class="mt-0.5 flex items-center gap-2 text-xs text-(--color-gray)">
                    <span>{{ dateTimeFormat(item.created_at.toISOString()) }}</span>
                    <UBadge v-if="item.task_status === 'done'" size="sm" variant="subtle" color="success">{{ t('layout.notifications.done') }}</UBadge>
                  </p>
                </div>
                <span v-if="!item.read_at" class="mt-1.5 size-2 shrink-0 rounded-full bg-(--color-primary)">
                  <span class="sr-only">{{ t('layout.notifications.unread') }}</span>
                </span>
              </NuxtLink>
            </li>
          </ul>

          <div v-if="hasMore" class="flex justify-center">
            <UButton size="xs" variant="outline" color="neutral" :loading="loading" data-cy="notification-load-more" @click="loadMore">
              {{ t('layout.notifications.loadMore') }}
            </UButton>
          </div>
        </div>
      </template>
    </USlideover>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { dateFormat, dateTimeFormat, currencyCompact } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const notificationsStore = useNotificationsStore()
const { items, unreadCount, hasMore, page } = storeToRefs(notificationsStore)

const open = ref(false)
const loading = ref(false)
const loadFailed = ref(false)
const markingAll = ref(false)

const badgeText = computed(() => (unreadCount.value > 99 ? '99+' : String(unreadCount.value)))

// Whose `body` says more than the headline: the note, the reason, the times.
const BODY_KINDS: InAppNotificationKind[] = ['mention', 'team_card_mention', 'content_request_dropped', 'content_post_due', 'content_results_due']

// The week's figures on one line; nothing lost or stale isn't mentioned.
const digestFigures = (data: WeeklyDigestFigures) => [
  t('layout.notifications.digest.won', { count: data.won, value: currencyCompact(data.won_value) }),
  t('layout.notifications.digest.newLeads', { count: data.new_leads }, data.new_leads),
  t('layout.notifications.digest.newDeals', { count: data.new_deals }, data.new_deals),
  data.lost > 0 ? t('layout.notifications.digest.lost', { count: data.lost }) : '',
  data.stale_deals > 0 ? t('layout.notifications.digest.stale', { count: data.stale_deals, value: currencyCompact(data.stale_value) }, data.stale_deals) : '',
].filter(Boolean).join(' · ')

const headline = (item: InAppNotification) => {
  switch (item.kind) {
    case 'task_due':
      return t('layout.notifications.taskDue', { title: item.title })
    case 'task_overdue':
      return t('layout.notifications.taskOverdue', { title: item.title })
    case 'mention': {
      // Most activities have no subject: then just "Ann mentioned you"; the
      // record's name is already the row's second line.
      const actor = item.actor_name || t('layout.notifications.someone')
      return item.title?.trim()
        ? t('layout.notifications.mention', { actor, title: item.title })
        : t('layout.notifications.mentionNoTitle', { actor })
    }
    case 'team_card_assigned':
    case 'team_card_mention': {
      const actor = item.actor_name || t('layout.notifications.someone')
      const key = item.kind === 'team_card_assigned' ? 'teamCardAssigned' : 'teamCardMention'
      return item.title?.trim()
        ? t(`layout.notifications.${key}`, { actor, title: item.title })
        : t(`layout.notifications.${key}NoTitle`, { actor })
    }
    case 'content_card_assigned': {
      const actor = item.actor_name || t('layout.notifications.someone')
      return item.title?.trim()
        ? t('layout.notifications.contentCardAssigned', { actor, title: item.title })
        : t('layout.notifications.contentCardAssignedNoTitle', { actor })
    }
    // The post's title / the Lead's name is the row's second line.
    case 'content_request_posted':
      return t('layout.notifications.contentRequestPosted')
    case 'content_request_dropped':
      return t('layout.notifications.contentRequestDropped')
    case 'content_idea_received':
      return t('layout.notifications.contentIdeaReceived', { actor: item.actor_name || t('layout.notifications.someone') })
    case 'content_card_ready':
      return t('layout.notifications.contentCardReady', { actor: item.actor_name || t('layout.notifications.someone') })
    case 'content_post_due':
      return t('layout.notifications.contentPostDue')
    case 'content_card_overdue':
      return t('layout.notifications.contentCardOverdue')
    case 'content_results_due':
      return t('layout.notifications.contentResultsDue')
    case 'lead_assigned':
      return t('layout.notifications.leadAssigned', { actor: item.actor_name || t('layout.notifications.someone') })
    case 'lead_uncontacted':
      return t('layout.notifications.leadUncontacted')
    case 'weekly_digest':
      return item.data
        ? t(item.data.test ? 'layout.notifications.weeklyDigestTest' : 'layout.notifications.weeklyDigest', { from: dateFormat(item.data.week_from), to: dateFormat(item.data.week_to) })
        : item.title
  }
}

// The badge: polled every minute while the tab is visible, and at once when
// it becomes visible again. A failed poll keeps the last count silently:
// a toast every minute while offline would be noise.
const POLL_MS = 60_000
const pollUnread = () => {
  if (document.visibilityState !== 'visible') return
  notificationsStore.fetchUnreadCount().catch(() => {})
}
let pollTimer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  pollUnread()
  pollTimer = setInterval(pollUnread, POLL_MS)
  document.addEventListener('visibilitychange', pollUnread)
})
onBeforeUnmount(() => {
  clearInterval(pollTimer)
  document.removeEventListener('visibilitychange', pollUnread)
})

const loadPage = async (pageNumber: number) => {
  loading.value = true
  loadFailed.value = false
  try {
    await notificationsStore.fetchPage(pageNumber)
  }
  catch (err) {
    loadFailed.value = true
    if (items.value.length) notifyApiError(err)
  }
  finally {
    loading.value = false
  }
}
const loadFirstPage = () => loadPage(1)
const loadMore = () => loadPage(page.value + 1)

// Opening the panel re-reads the first page and the count, so it never
// shows a stale list from the last time it was open.
watch(open, (isOpen) => {
  if (!isOpen) return
  loadFirstPage()
  pollUnread()
})

const onOpenItem = (item: InAppNotification) => {
  open.value = false
  if (!item.read_at) notificationsStore.markRead(item.id).catch(notifyApiError)
}

const onMarkAllRead = async () => {
  markingAll.value = true
  try {
    await notificationsStore.markAllRead()
    success(t('layout.notifications.allMarkedRead'))
  }
  catch (err) {
    notifyApiError(err)
  }
  finally {
    markingAll.value = false
  }
}
</script>
