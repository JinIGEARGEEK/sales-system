<template>
  <div class="mb-8" data-cy="dashboard-my-day">
    <DashboardSectionHeader
      :title="t('crm.dashboard.sectionMyDay')"
      :link-to="myTasksLink"
      :link-text="t('crm.dashboard.myDayAllTasks')"
    />

    <!-- Nothing due and nothing stale: one line (plus what's next) instead
    of two empty cards. -->
    <div
      v-if="allClear"
      class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-(--color-light-gray-2) bg-white px-4 py-2.5 text-sm"
      data-cy="dashboard-my-day-clear"
    >
      <span class="flex items-center gap-1.5 text-(--color-gray)">
        <UIcon name="material-symbols:check-circle-outline" class="size-4 text-(--color-success-toast)" aria-hidden="true" />
        {{ t(showStaleDeals ? 'crm.dashboard.myDayAllClear' : 'crm.dashboard.myDayNoTasks') }}
      </span>
      <template v-if="upNext.length">
        <span class="text-xs text-(--color-gray)">· {{ t('crm.dashboard.myDayUpNext') }}:</span>
        <NuxtLink
          v-for="task in upNext"
          :key="task.id"
          :to="task.path || myTasksLink"
          class="flex min-w-0 max-w-full items-center gap-1.5 hover:underline"
        >
          <span class="truncate">{{ task.title }}</span>
          <span class="shrink-0 text-xs text-(--color-gray)" :title="dateFormat(task.due_date)">{{ dueText(task.due_date) }}</span>
        </NuxtLink>
      </template>
    </div>

    <div v-else class="grid grid-cols-1 gap-4" :class="{ 'lg:grid-cols-2': showStaleDeals }">
      <UCard>
        <template #header>
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex size-7 shrink-0 items-center justify-center rounded-full bg-(--color-primary)/10">
              <UIcon name="material-symbols:today-outline" class="size-4 text-(--color-primary)" />
            </div>
            <CardTitle size="lg">{{ t('crm.dashboard.myTasks') }}</CardTitle>
            <UBadge v-if="overdueTotal > 0" color="error" variant="subtle" :label="t('crm.dashboard.myOverdueCount', { count: overdueTotal })" />
            <UBadge color="primary" variant="subtle" :label="t('crm.dashboard.myTodayCount', { count: todayTotal })" />
            <!-- Managers can switch to the whole team's pending tasks
            (soonest due first, overdue in red): the old separate
            "Upcoming follow-ups" card, folded in here. -->
            <div v-if="teamTasks" class="ml-auto flex rounded-md bg-(--color-light-gray-1) p-0.5" role="group" :aria-label="t('crm.dashboard.myTasks')">
              <button
                v-for="option in VIEW_OPTIONS"
                :key="option"
                type="button"
                class="rounded px-2 py-0.5 text-xs"
                :class="view === option ? 'bg-white font-medium text-(--color-black) shadow-sm' : 'text-(--color-gray) hover:text-(--color-black)'"
                :aria-pressed="view === option"
                :data-cy="`dashboard-my-day-view-${option}`"
                @click="view = option"
              >
                {{ t(option === 'mine' ? 'crm.dashboard.myDayViewMine' : 'crm.dashboard.myDayViewTeam') }}
              </button>
            </div>
          </div>
        </template>
        <div v-if="view === 'team' && teamTasks" class="flex flex-col gap-2" data-cy="dashboard-team-tasks">
          <p v-if="teamTasks.length === 0" class="py-6 text-center text-sm text-(--color-gray)">{{ t('crm.dashboard.myDayNoTeamTasks') }}</p>
          <NuxtLink
            v-for="task in teamTasks"
            :key="task.id"
            :to="task.path || '/crm/tasks'"
            class="flex items-center justify-between gap-3 rounded-lg border border-(--color-light-gray-2) px-4 py-2.5 hover:bg-(--color-light-gray-1)"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium" :title="task.title">{{ task.title }}</p>
              <p class="truncate text-xs text-(--color-gray)" :title="`${task.relatedLabel} · ${task.assignedToName}`">{{ task.relatedLabel }} · {{ task.assignedToName }}</p>
            </div>
            <UBadge :color="taskDueColor(task)" variant="subtle" class="shrink-0" :title="dateFormat(task.due_date)">
              {{ dueText(task.due_date) }}
            </UBadge>
          </NuxtLink>
          <NuxtLink to="/crm/tasks" class="text-center text-xs font-medium text-(--color-primary) hover:underline">
            {{ t('crm.dashboard.myDayTeamAllTasks') }}
          </NuxtLink>
        </div>
        <div v-else-if="loading" class="flex flex-col gap-2">
          <USkeleton v-for="i in 3" :key="`my-task-skeleton-${i}`" class="h-12 w-full rounded-lg" />
        </div>
        <div v-else-if="tasks.length === 0" class="py-6 text-center text-sm text-(--color-gray)">
          {{ t('crm.dashboard.myDayNoTasks') }}
        </div>
        <div v-else class="flex flex-col gap-2">
          <NuxtLink
            v-for="task in tasks"
            :key="task.id"
            :to="task.path || myTasksLink"
            class="flex items-center justify-between gap-3 rounded-lg border border-(--color-light-gray-2) px-4 py-2.5 hover:bg-(--color-light-gray-1)"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium" :title="task.title">{{ task.title }}</p>
              <p class="truncate text-xs text-(--color-gray)">{{ task.relatedLabel }}</p>
            </div>
            <UBadge :color="taskDueColor(task)" variant="subtle" class="shrink-0" :title="dateFormat(task.due_date)">
              {{ dueText(task.due_date) }}
            </UBadge>
          </NuxtLink>
          <NuxtLink
            v-if="overdueTotal + todayTotal > tasks.length"
            :to="myTasksLink"
            class="text-center text-xs font-medium text-(--color-primary) hover:underline"
          >
            {{ t('crm.dashboard.myDayMoreTasks', { count: overdueTotal + todayTotal - tasks.length }) }}
          </NuxtLink>
        </div>
        <!-- What comes after today, so nobody needs a second task list
        further down the page. -->
        <div v-if="!loading && upNext.length" class="mt-3 border-t border-(--color-light-gray-2) pt-2" data-cy="dashboard-my-day-up-next">
          <p class="mb-1 text-xs text-(--color-gray)">{{ t('crm.dashboard.myDayUpNext') }}</p>
          <NuxtLink
            v-for="task in upNext"
            :key="task.id"
            :to="task.path || myTasksLink"
            class="flex items-center justify-between gap-3 rounded-md px-2 py-1 text-sm hover:bg-(--color-light-gray-1)"
          >
            <span class="min-w-0 truncate" :title="task.title">{{ task.title }}</span>
            <span class="shrink-0 text-xs text-(--color-gray)" :title="dateFormat(task.due_date)">{{ dueText(task.due_date) }}</span>
          </NuxtLink>
        </div>
      </UCard>

      <UCard v-if="showStaleDeals">
        <template #header>
          <div class="flex items-center gap-2">
            <div class="flex size-7 shrink-0 items-center justify-center rounded-full bg-(--color-warning-hover)/15">
              <UIcon name="material-symbols:schedule-outline" class="size-4 text-(--color-warning-hover)" />
            </div>
            <CardTitle size="lg">{{ t('crm.dashboard.myStaleDeals') }}</CardTitle>
            <UBadge v-if="staleDeals.length > 0" color="warning" variant="subtle" :label="String(staleDeals.length)" />
          </div>
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.dashboard.myStaleDealsHint') }}</p>
        </template>
        <div v-if="loading" class="flex flex-col gap-2">
          <USkeleton v-for="i in 3" :key="`my-deal-skeleton-${i}`" class="h-12 w-full rounded-lg" />
        </div>
        <div v-else-if="staleDeals.length === 0" class="py-6 text-center text-sm text-(--color-gray)">
          {{ t('crm.dashboard.myDayNoStaleDeals') }}
        </div>
        <div v-else class="flex max-h-72 flex-col gap-2 overflow-y-auto">
          <NuxtLink
            v-for="deal in staleDeals"
            :key="deal.id"
            :to="`/crm/deals/${deal.id}`"
            class="flex items-center justify-between gap-3 rounded-lg border border-(--color-light-gray-2) px-4 py-2.5 hover:bg-(--color-light-gray-1)"
          >
            <div class="min-w-0">
              <p class="truncate text-sm font-medium" :title="deal.title">{{ deal.title }}</p>
              <p class="truncate text-xs text-(--color-gray)">{{ deal.stage }}</p>
            </div>
            <UBadge color="warning" variant="subtle" class="shrink-0">
              {{ t('crm.dashboard.daysInStage', { days: deal.days }) }}
            </UBadge>
          </NuxtLink>
        </div>
      </UCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { taskDueText } from '~/composables/utils/useTaskDue'

const { t } = useI18n()
const { dateFormat } = useFormatter()

// Every row here is a pending task: its due date in words ("2 days
// overdue", "Due today", "In 3 days"), the full date on hover.
const dueText = (dueDate: Date) => taskDueText({ status: 'pending', due_date: dueDate }, t, dateFormat)
const userStore = useUserStore()

// The Tasks page filtered to the viewer, so its list matches these counts.
const myTasksLink = computed(() => `/crm/tasks?assigned_to=${userStore.id}`)

const props = defineProps<{
  // The signed-in user's pending tasks due today or earlier, most overdue first.
  tasks: { id: number, title: string, due_date: Date, status: TaskStatus, relatedLabel: string, path: string }[]
  overdueTotal: number
  todayTotal: number
  // Open deals assigned to the user that have sat in their stage past that
  // stage's stale threshold (same rule as the Overview Pipeline's "Stale").
  staleDeals: { id: number, title: string, stage: string, days: number }[]
  showStaleDeals: boolean
  // The user's next few pending tasks due after today, soonest first.
  upNext: { id: number, title: string, due_date: Date, path: string }[]
  // Managers only: the team's pending tasks, soonest due first (null hides
  // the Mine / Whole team switch).
  teamTasks?: { id: number, title: string, due_date: Date, status: TaskStatus, relatedLabel: string, path: string, assignedToName: string }[] | null
  loading: boolean
}>()

const VIEW_OPTIONS = ['mine', 'team'] as const
const view = ref<typeof VIEW_OPTIONS[number]>('mine')

// A manager's strip stays a card while the team has pending tasks, so the
// Whole team view is still one click away.
const allClear = computed(() => !props.loading
  && props.tasks.length === 0
  && !props.teamTasks?.length
  && (!props.showStaleDeals || props.staleDeals.length === 0))
</script>
