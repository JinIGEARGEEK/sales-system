<template>
  <div class="p-5">
    <CrmRecordDetailLayout v-if="deal">
      <template #header>
        <PageHeader :title="deal.title" @back="goBack()">
          <CrmAdCampaignBadge :campaign-id="deal.ad_campaign_id" />
          <template #actions>
            <div class="flex flex-wrap items-center gap-2">
              <!-- One click to call, email or LINE the deal's contact, then
                   an offer to log it (same as the Lead page). -->
              <div v-if="hasContactRoute" class="flex min-w-0 items-center" data-cy="deal-header-contact">
                <span class="max-w-40 truncate text-xs text-(--color-gray) max-md:hidden" :title="contact?.name">{{ contact?.name }}</span>
                <CrmContactAction kind="phone" :value="contact?.phone" placement="header" @used="onContactUsed" />
                <CrmContactAction kind="email" :value="contact?.email" placement="header" @used="onContactUsed" />
                <CrmContactAction kind="line" :value="contact?.line_id" placement="header" @used="onContactUsed" />
              </div>
              <!-- Quick Add's modals, prefilled with this Deal (useQuickAdd).
                   Won/Lost live on the stage stepper below (one place). -->
              <ButtonPrimary
                v-if="canLogActivity"
                :label="t('crm.deals.detail.logActivity')"
                icon="material-symbols:edit-note-outline"
                outline
                data-cy="deal-log-activity"
                @click="openActivity({ type: 'deal', id: deal.id })"
              />
              <ButtonPrimary
                v-if="canAddTask"
                :label="t('crm.deals.detail.addTask')"
                icon="material-symbols:task-alt"
                outline
                data-cy="deal-add-task"
                @click="openTask({ type: 'deal', id: deal.id })"
              />
              <!-- Phones have it in the bottom bar's "+", linked to this Deal. -->
              <ButtonPrimary
                v-if="canLogActivity"
                class="max-md:hidden"
                :label="t('marketing.sendIdea.button')"
                icon="material-symbols:lightbulb-outline"
                outline
                data-cy="deal-send-idea"
                @click="openIdea({ type: 'deal', id: deal.id })"
              />
            </div>
          </template>
        </PageHeader>

        <!-- Click a stage to move the Deal there (PATCH /deals/:id/stage), with
             the same Lost-reason prompt / Won hand-off as the board. -->
        <CrmDealStageStepper
          v-if="stepperStages.length > 0"
          class="mb-4"
          :stages="stepperStages"
          :current="deal.stage"
          :disabled="stageMoving"
          @select="onStepperSelect"
        />
      </template>

      <template #summary>
        <CrmSummaryItem :label="t('crm.components.recordDetail.value')" icon="material-symbols:payments-outline" :value="currency(deal.value)" data-cy="summary-value" />
        <CrmSummaryItem :label="t('crm.components.recordDetail.stage')" icon="material-symbols:flag-outline" data-cy="summary-stage">
          <UBadge :color="stageBadgeColor" variant="subtle" size="sm">{{ deal.stage }}</UBadge>
          <span v-if="deal.status === 'open'" class="text-xs" :class="stageStale ? 'text-amber-700' : 'text-(--color-gray)'" data-cy="summary-days-in-stage">
            {{ t('crm.components.recordDetail.daysInStage', { count: dealDaysInStage }, dealDaysInStage) }}
          </span>
        </CrmSummaryItem>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.expectedClose')"
          icon="material-symbols:event-outline"
          :tone="deal.expected_close_date ? 'default' : (deal.status === 'open' ? 'warning' : 'muted')"
          :value="deal.expected_close_date ? dateFormat(deal.expected_close_date) : (deal.status === 'open' ? t('crm.components.recordDetail.noCloseDate') : '-')"
          data-cy="summary-close-date"
        />
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.owner')"
          icon="material-symbols:person-outline"
          :tone="deal.assigned_to ? 'default' : 'muted'"
          :value="deal.assigned_to ? teamMembersStore.nameById(deal.assigned_to) : t('crm.components.recordDetail.unassigned')"
          data-cy="summary-owner"
        />
        <CrmSummaryFollowUp
          :next-task="nextTask"
          :last-activity="lastActivity"
          :can-add-task="canAddTask"
          :can-log="canLogActivity"
          @add-task="openTask({ type: 'deal', id: deal.id })"
          @log-activity="openActivity({ type: 'deal', id: deal.id })"
        />
      </template>

      <template #tabs>
        <TabStrip class="mb-4" :model-value="activeTab" :items="tabItems" data-cy="deal-tab-strip" @update:model-value="onTabChange" />
      </template>

      <NuxtPage />

      <!-- The rail sits beside the Overview form only: the other tabs'
           tables need the full width. -->
      <template v-if="activeTab === 'overview'" #rail>
        <CrmNextStepCard
          related-type="deal"
          :related-id="deal.id"
          :open-tasks="openTasks"
          :can-add="canAddTask"
          view-all
          @view-all="onTabChange('tasks')"
        />
        <CrmRecentActivityCard :items="activities" @view-all="onTabChange('activity')" />
        <CrmDealLinkedRecordsCard :deal="deal" />
        <CrmOwnerHistoryCard v-if="canViewOwnerHistory" :deal-id="deal.id" />
      </template>
    </CrmRecordDetailLayout>

    <DetailSkeleton v-else-if="dealPending" />
    <NotFoundState v-else :message="t('crm.deals.detail.dealNotFound')" back-to="/crm/deals" />

    <!-- The stepper moving a Won/Lost deal to an open stage: same confirm
         as the board. -->
    <CrmDealReopenConfirmModal
      :deal="deal"
      :stage="reopenTargetStage"
      @cancel="reopenTargetStage = null"
      @confirm="onConfirmReopen"
    />

    <!-- The one Create Project prompt for this Deal: the Overview save and
         the Contracts tab's signed-contract flow reach it through the
         injected useDealWonHandoff instance, so it never opens twice. -->
    <CrmWonHandoffModals :handoff="wonHandoff" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES, TASK_ROLES } from '~/constants/roles'
import type { ContactKind } from '~/composables/utils/useContactHref'

const { t } = useI18n()

useHead({ title: t('crm.deals.detail.pageTitle') })

const route = useRoute()
const { success, info } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const dealsStore = useDealsStore()
const pipelineStagesStore = usePipelineStagesStore()

const { dealId, deal, dealPending } = useCurrentDeal()

// Always back to the Deals list, not useBackNavigation's "return to actual
// previous page" behavior; every tab under this detail page (overview,
// quotes, contracts, payments, tasks, activity, attachments) shares this one
// back arrow, and a rep bouncing between them or arriving via a cross-link
// from another entity's detail page expects a Deal's back arrow to mean
// "back to Deals", not history-back to wherever they came from.
const goBack = () => navigateTo('/crm/deals')

onMounted(() => {
  if (dealsStore.items.length === 0) dealsStore.fetchAll().catch(notifyApiError)
  if (pipelineStagesStore.items.length === 0) pipelineStagesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

// Tab navigation is route-driven: "overview" lives at the base `/crm/deals/:id`
// route (pages/crm/deals/[id]/index.vue), the rest are their own child routes
// rendered into <NuxtPage /> above; this file only owns the header + tab bar
// that persist across all of them.
const activeTab = computed(() => {
  const segments = route.path.split('/').filter(Boolean)
  const last = segments[segments.length - 1]
  return last === String(dealId) ? 'overview' : last
})


function onTabChange (value: string | number) {
  navigateTo(value === 'overview' ? `/crm/deals/${dealId}` : `/crm/deals/${dealId}/${value}`)
}

// The overdue badge on the Tasks tab needs this Deal's tasks before that tab
// is opened (the tab's own useTaskList shares the same request).
const { overdueCount: dealOverdueTaskCount } = useTaskList('deal', dealId, 'crm.deals.detail.addTaskSuccess', 'crm.deals.detail.editTaskSuccess')
const tabItems = computed(() => [
  { label: t('crm.deals.detail.tabs.overview'), value: 'overview' },
  { label: t('scoping.tab'), value: 'scope' },
  { label: t('crm.deals.detail.tabs.quotes'), value: 'quotes' },
  { label: t('crm.deals.detail.tabs.contracts'), value: 'contracts' },
  { label: t('crm.deals.detail.tabs.payments'), value: 'payments' },
  { label: dealOverdueTaskCount.value > 0 ? `${t('crm.deals.detail.tabs.tasks')} (${dealOverdueTaskCount.value})` : t('crm.deals.detail.tabs.tasks'), value: 'tasks' },
  { label: t('crm.deals.detail.tabs.attachments'), value: 'attachments' },
  { label: t('crm.deals.detail.tabs.activity'), value: 'activity' },
  // Deal Outcome Factors; flagged while a closed Deal has no review yet.
  { label: outcomeNeedsReview.value ? `${t('crm.outcome.tab')} (!)` : t('crm.outcome.tab'), value: 'outcome' },
])

// A closed Deal whose current outcome has no review (closed before reviews
// were asked, or through a path that doesn't ask): the tab says so.
const outcomeReviewsStore = useOutcomeReviewsStore()
const outcomeNeedsReview = computed(() => {
  const result = dealOutcomeResult(deal.value?.status)
  if (!result || !outcomeReviewsStore.reviewsLoaded('deal', dealId)) return false
  return !outcomeReviewsStore.reviewsFor('deal', dealId).some(r => r.result === result)
})
watch(() => deal.value?.status, (status) => {
  if (dealOutcomeResult(status)) outcomeReviewsStore.fetchReviews('deal', dealId).catch(() => {})
}, { immediate: true })

// The summary strip and right rail: next task, latest activity (fetched
// here: the Activity tab isn't open yet), owner, days in stage.
const { openTasks, nextTask, activities, lastActivity } = useRecordFollowUp('deal', dealId, { loadActivities: true })
const teamMembersStore = useTeamMembersStore()
const { currency, dateFormat } = useFormatter()
// Whole days since it entered this stage (the board's daysInStage rule).
const dealDaysInStage = computed(() => deal.value
  ? Math.max(0, -daysFromToday(new Date(deal.value.stage_entered_at ?? deal.value.created_at)) || 0)
  : 0)
// Past the stage's "stale after" days (Pipeline Config), like the board's card.
const stageStale = computed(() => {
  const staleDays = deal.value ? pipelineStagesStore.byName(deal.value.stage)?.stale_days : null
  return Boolean(staleDays) && dealDaysInStage.value > staleDays!
})

const { stageBadgeColor: stageColorFor } = useDealStageColor()
const stageBadgeColor = computed(() => deal.value ? stageColorFor(deal.value.stage) : 'neutral')

const wonHandoff = provideDealWonHandoff()
const { markWon, promptCreateProject } = wonHandoff

// A Lead dropped into Won on the board lands here with ?won_handoff=1 (the
// board already created the follow-up task): offer Create Project once.
if (route.query[WON_HANDOFF_QUERY] === '1') {
  // Stripped once mounted: a replace during setup races the navigation
  // that's still landing here and gets dropped.
  const router = useRouter()
  onMounted(() => {
    // A filter, not `const { [WON_HANDOFF_QUERY]: _, ...rest }`: unimport
    // reads any name inside a `const {…}` pattern as a local declaration, so
    // that destructure would stop WON_HANDOFF_QUERY being auto-imported at all.
    const query = Object.fromEntries(Object.entries(route.query).filter(([key]) => key !== WON_HANDOFF_QUERY))
    router.replace({ query })
  })
  const offerProject = (value: Deal | null | undefined) => {
    if (!value) return false
    if (value.status === 'won') promptCreateProject(value)
    return true
  }
  if (!offerProject(deal.value)) {
    const stop = watch(deal, (value) => {
      if (offerProject(value)) stop()
    })
  }
}
const notifyStageChangeError = useStageChangeErrorNotifier()
// Moving a Won deal with money attached out of Won (stepper / Mark Lost):
// explained, or a manager gives a reason and it's retried.
const wonDealGuard = useWonDealGuard()

// Won and Lost on the stepper ask the Deal Outcome Factors review first
// (useOutcomePrompt, the same pop-up as the board and the Overview panel);
// it doubles as the confirmation, so Cancel moves nothing. Won then runs the
// hand-off (follow-up task + Create Project, contract gate via
// notifyStageChangeError); a loss's lost_reason follows the review's main
// reason, so it reads the same in reports.
const outcomePrompt = useOutcomePrompt()
const closeDeal = async (stage: string, result: 'won' | 'lost') => {
  if (!deal.value) return
  const review = await outcomePrompt.ask(result, { name: deal.value.title, stage })
  if (!review || !deal.value) return
  stageMoving.value = true
  try {
    if (result === 'won') {
      await markWon(deal.value, review)
      return
    }
    const updated = await wonDealGuard.updateStage(deal.value.id, stage as DealStage, {
      lostReason: lostReasonForOutcome(review.primary_reason),
      outcomeReview: review,
    })
    if (updated) {
      success(t('crm.deals.detail.markLostSuccess'))
      await outcomePrompt.addCheckBackTask(updated)
    }
  } catch (err) {
    notifyStageChangeError(err)
  } finally {
    stageMoving.value = false
  }
}

const { hasRole } = useRole()
const canLogActivity = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const canAddTask = computed(() => hasRole(...TASK_ROLES))
// Owner History: Admin/Sales Manager only (FR-CRM-025/M-8): GET /audit-log
// returns only stage_changed entries to everyone else.
const canViewOwnerHistory = computed(() => hasRole('Admin', 'Sales Manager'))
const { openActivity, openTask, openIdea } = useQuickAdd()

// The deal's contact, for the header's call/email/LINE buttons. Overview's
// linked-records card already loads it, so only the other tabs ask here.
const contactsStore = useContactsStore()
const contact = computed(() => contactsStore.items.find(c => c.id === deal.value?.contact_id) ?? null)
watch(() => deal.value?.contact_id, (id) => {
  if (id && activeTab.value !== 'overview' && !contact.value) contactsStore.fetchOne(id).catch(() => {})
}, { immediate: true })
const hasContactRoute = computed(() => Boolean(contact.value
  && (contactHref('phone', contact.value.phone) || contactHref('email', contact.value.email) || contactHref('line', contact.value.line_id))))
const onContactUsed = (kind: ContactKind) => {
  if (!canLogActivity.value) return
  info(t(`crm.deals.detail.logPrompt.${kind}`), {
    label: t('crm.deals.detail.logPrompt.action'),
    onClick: () => openActivity({ type: 'deal', id: dealId }, CONTACT_ACTIVITY[kind]),
  })
}

// Stage stepper: every active stage in configured order, Won and Lost
// included; the one place to close a Deal from this page (the header's
// Mark Won / Mark Lost buttons duplicated those two steps and were dropped
// 2026-12-12). Won and Lost go through closeDeal (the outcome review), and
// any other stage moves straight away. The store's updated Deal flows into
// the Overview form, which keeps any unsaved edits to other fields.
const stepperStages = computed(() => pipelineStagesStore.items
  .filter(s => s.is_active)
  .sort((a, b) => a.sort_order - b.sort_order))
const stageMoving = ref(false)
const onStepperSelect = async (stage: string) => {
  if (!deal.value || stage === deal.value.stage || stageMoving.value) return
  const row = pipelineStagesStore.byName(stage)
  if (row?.is_won_stage) {
    await closeDeal(stage, 'won')
    return
  }
  if (row?.is_lost_stage) {
    await closeDeal(stage, 'lost')
    return
  }
  if (deal.value.status !== 'open') {
    reopenTargetStage.value = stage
    return
  }
  await moveToStage(stage)
}

const moveToStage = async (stage: string) => {
  if (!deal.value) return
  const id = deal.value.id
  stageMoving.value = true
  try {
    const updated = await wonDealGuard.updateStage(id, stage as DealStage)
    if (updated) success(t('crm.deals.detail.stageChangeSuccess', { stage }))
  } catch (err) {
    notifyStageChangeError(err)
  } finally {
    stageMoving.value = false
  }
}

const reopenTargetStage = ref<string | null>(null)
const onConfirmReopen = async () => {
  const stage = reopenTargetStage.value
  reopenTargetStage.value = null
  if (stage) await moveToStage(stage)
}
</script>
