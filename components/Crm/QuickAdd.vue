<template>
  <template v-if="menuItems.length > 0">
    <UDropdownMenu :items="menuItems" :content="{ align: 'start' }" :ui="{ content: 'w-64' }">
      <UButton
        icon="material-symbols:add"
        variant="ghost"
        color="neutral"
        size="md"
        class="shrink-0 rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
        :aria-label="t('layout.quickAdd.trigger')"
        data-cy="quick-add"
      />
    </UDropdownMenu>

    <CrmAddActivityModal
      v-model:open="activityOpen"
      show-related-picker
      :default-type="activityType"
      :default-related-type="prefill?.type"
      :default-related-id="prefill?.id"
      @submit="onSubmitActivity"
    />
    <CrmAddTaskModal
      v-model:open="taskOpen"
      show-related-picker
      :default-related-type="prefill?.type"
      :default-related-id="prefill?.id"
      @submit="onSubmitTask"
    />
    <MarketingSendIdeaModal v-model:open="ideaOpen" :target="prefill" />
    <template v-if="marketingAsked">
      <LazyMarketingContentDialogs ref="contentDialogs" />
      <LazyMarketingResultsDialogs ref="resultsDialogs" />
    </template>
  </template>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// Topbar "+" next to Global Search: log an activity or add a task from any
// page, picking the record in the modal's own Relates-to picker (the same
// mode /crm/activities and /crm/tasks use). Gated like those two pages:
// Activities to SALES_PIPELINE_ROLES, Tasks to TASK_ROLES. It also sends an
// idea to Marketing, and in Marketing mode adds a content idea or a post's
// results. Shift+A / Shift+T / Shift+I open them directly (prefilled with the detail page's record, see useQuickAdd); Nuxt UI's defineShortcuts ignores them while typing in
// an input, so a capital letter in a form never triggers one.
const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { logActivity } = useLogActivity()
const tasksStore = useTasksStore()

// Menu entries and their role gates: useQuickAddMenu (shared with the phone
// bottom bar's "+").
const { items: menuItems, canLogActivity, canAddTask, canSendIdea, canAddContent } = useQuickAddMenu()

const activityOpen = ref(false)
const taskOpen = ref(false)
const ideaOpen = ref(false)
// The Relates-to prefill: the record a row menu / Deal header asked for
// (useQuickAdd), else the detail page the user is on (deal/company/contact/
// lead/prospect). Set before `open` flips, since the modal's form reads it
// when it resets on open.
const route = useRoute()
const prefill = ref<QuickAddTarget | null>(null)
const activityType = ref<ActivityType | null>(null)
const openActivity = (target?: QuickAddTarget | null, type?: ActivityType | null) => {
  activityType.value = type ?? null
  prefill.value = target ?? relatedTargetFromPath(route.path)
  taskOpen.value = false
  ideaOpen.value = false
  activityOpen.value = true
}
const openTask = (target?: QuickAddTarget | null) => {
  prefill.value = target ?? relatedTargetFromPath(route.path)
  activityOpen.value = false
  ideaOpen.value = false
  taskOpen.value = true
}
const openIdea = (target?: QuickAddTarget | null) => {
  prefill.value = target ?? relatedTargetFromPath(route.path)
  activityOpen.value = false
  taskOpen.value = false
  ideaOpen.value = true
}

// Marketing's own dialogs load the first time one is asked for, then open.
const marketingAsked = ref(false)
const pendingAsk = ref<'content' | 'results' | null>(null)
const contentDialogs = useTemplateRef<{ openAdd: () => void }>('contentDialogs')
const resultsDialogs = useTemplateRef<{ openPost: () => void }>('resultsDialogs')
const askMarketing = (kind: 'content' | 'results') => {
  marketingAsked.value = true
  pendingAsk.value = kind
}
watch([pendingAsk, contentDialogs, resultsDialogs], () => {
  if (pendingAsk.value === 'content' && contentDialogs.value) contentDialogs.value.openAdd()
  else if (pendingAsk.value === 'results' && resultsDialogs.value) resultsDialogs.value.openPost()
  else return
  pendingAsk.value = null
}, { flush: 'post' })

const { request } = useQuickAdd()
watch(request, (value) => {
  if (!value) return
  if (value.kind === 'activity' && canLogActivity.value) openActivity(value.target, value.activityType)
  if (value.kind === 'task' && canAddTask.value) openTask(value.target)
  if (value.kind === 'idea' && canSendIdea.value) openIdea(value.target)
  if ((value.kind === 'content' || value.kind === 'results') && canAddContent.value) askMarketing(value.kind)
})

defineShortcuts(computed(() => extractShortcuts(menuItems.value)))

// Resolving false/submitFailure() keeps the modal open with the form intact
// (useAwaitableSubmit); a submitFailure's 422 fields land on the inputs.
const onSubmitActivity = (payload: ActivityFormSubmit) => {
  if (!payload.related_type || !payload.related_id) return false
  return logActivity(payload.related_type, payload.related_id, payload, t('layout.quickAdd.activityLogged'))
}

const onSubmitTask = async (payload: { title: string, description: string, due_date: Date, priority: CrmTaskPriority, assigned_to: number | null, related_type?: TaskRelatedType, related_id?: number }) => {
  if (!payload.related_type || !payload.related_id) return false
  try {
    await tasksStore.add(payload as Omit<Task, 'id' | 'status' | 'created_at'>)
    success(t('layout.quickAdd.taskAdded'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
</script>
