import { TASK_ASSIGNEE_ROLES } from '~/constants/roles'
import { taskGroupQuery } from '~/composables/utils/useTaskGroups'
import { OVERVIEW_STALE_DAYS, daysInStage, isStaleCard } from '~/composables/utils/usePipelineOverview'

const TASK_LIMIT = 6
// The user's next pending tasks after today.
const UP_NEXT_LIMIT = 3

// "My day" (2026-09-25), on the Sales dashboard and the Marketing overview:
// the signed-in user's own overdue + due-today tasks (two exact server
// queries on the same due-date boundaries as the Tasks page's groups), what's
// next and, with `staleDeals`, their stale open deals (same per-stage rule as
// the Overview Pipeline's "Stale" highlight). Independent of any filter bar:
// it's "what do I need to do today", not a metric. `myDay` is <DashboardMyDay>'s
// props (v-bind it).
export const useMyDay = (options: { staleDeals: MaybeRefOrGetter<boolean> }) => {
  const { hasRole } = useRole()
  const userStore = useUserStore()
  const tasksStore = useTasksStore()
  const dealsStore = useDealsStore()
  const pipelineStagesStore = usePipelineStagesStore()
  const { resolveRelated } = useRelatedRecord()
  const { notifyApiError } = useApiErrorNotifier()

  const canViewMyDay = computed(() => hasRole(...TASK_ASSIGNEE_ROLES) && userStore.id > 0)
  const showStaleDeals = computed(() => toValue(options.staleDeals))

  const overdue = ref<Task[]>([])
  const today = ref<Task[]>([])
  const overdueTotal = ref(0)
  const todayTotal = ref(0)
  const upNext = ref<Task[]>([])
  const openDeals = ref<Deal[]>([])
  const loading = ref(false)

  const load = async () => {
    loading.value = true
    const me = String(userStore.id)
    try {
      const [late, due, next, deals] = await Promise.all([
        tasksStore.fetchList({ ...taskGroupQuery('overdue'), assigned_to: me, per_page: TASK_LIMIT }),
        tasksStore.fetchList({ ...taskGroupQuery('today'), assigned_to: me, per_page: TASK_LIMIT }),
        tasksStore.fetchList({ ...taskGroupQuery('upcoming'), assigned_to: me, per_page: UP_NEXT_LIMIT }),
        showStaleDeals.value
          ? dealsStore.fetchList({ assigned_to: me, status: 'open', per_page: 200 })
          : Promise.resolve(null),
      ])
      overdue.value = late.items
      overdueTotal.value = late.total
      today.value = due.items
      todayTotal.value = due.total
      upNext.value = next.items
      openDeals.value = deals?.items ?? []
    } catch (err) {
      notifyApiError(err)
    } finally {
      loading.value = false
    }
  }
  // Role/user resolution can land after mount (hydrate-auth.client.ts).
  watch(canViewMyDay, (canView) => { if (canView) load() }, { immediate: true })

  const withRelated = (task: Task) => ({ ...task, ...resolveRelated(task.related_type, task.related_id) })

  const staleDeals = computed(() => openDeals.value
    .map((deal) => {
      const stage = pipelineStagesStore.byName(deal.stage)
      if (stage?.is_won_stage || stage?.is_lost_stage) return null
      const timing = { stage_entered_at: deal.stage_entered_at ?? null, created_at: deal.created_at.toISOString() }
      if (!isStaleCard(timing, stage?.stale_days ?? OVERVIEW_STALE_DAYS)) return null
      return { id: deal.id, title: deal.title, stage: deal.stage, days: daysInStage(timing) }
    })
    .filter((deal): deal is NonNullable<typeof deal> => deal !== null)
    .sort((a, b) => b.days - a.days))

  const myDay = computed(() => ({
    tasks: [...overdue.value, ...today.value].slice(0, TASK_LIMIT).map(withRelated),
    overdueTotal: overdueTotal.value,
    todayTotal: todayTotal.value,
    upNext: upNext.value.map(withRelated),
    staleDeals: staleDeals.value,
    showStaleDeals: showStaleDeals.value,
    loading: loading.value,
  }))

  return { canViewMyDay, myDay }
}
