<template>
  <div class="p-5">
    <CrmRecordDetailLayout v-if="lead">
      <template #header>
        <PageHeader :title="recordName(lead.name)" @back="goBack()">
          <CrmMarketingConsent entity="lead" :record="lead" />
          <CrmAdCampaignBadge :campaign-id="lead.ad_campaign_id" />

          <template #actions>
            <div class="flex items-center gap-1 md:gap-2">
              <!-- One-click call / email / LINE on every tab (the form's
                   label buttons are only on Overview); each offers to log
                   what happened afterwards. -->
              <div v-if="hasContactRoute" class="flex items-center" data-cy="lead-header-contact">
                <CrmContactAction kind="phone" :value="lead.phone" placement="header" @used="onContactUsed" />
                <CrmContactAction kind="email" :value="lead.email" placement="header" @used="onContactUsed" />
                <CrmContactAction kind="line" :value="lead.line_id" placement="header" @used="onContactUsed" />
              </div>
              <!-- One filled action (Convert to Deal, or View deal once
                   converted); Add to campaign and Delete wait in ⋮. Both
                   Convert and the edits are Sales-pipeline actions
                   (backend-enforced: PUT/convert/DELETE on /leads/:id;
                   Marketing included since 2026-09-23); Operation can open
                   this page read-only through a direct link. -->
              <CrmHeaderActions :actions="headerActions" />
            </div>
          </template>
        </PageHeader>
        <CrmLeadStatusStepper
          :stages="stepperStages"
          :current="lead.status"
          :disabled="!canChangeStatus || statusMoving"
          :disabled-reason="statusLockedReason"
          @select="onSelectStatus"
        />
      </template>

      <template #summary>
        <CrmSummaryItem :label="t('crm.components.recordDetail.status')" icon="material-symbols:flag-outline" data-cy="summary-status">
          <UBadge size="sm" :color="leadStatusColor(lead.status)" variant="subtle">{{ lead.status }}</UBadge>
          <span v-if="disqualifiedReasonText" class="text-xs text-(--color-dark-gray)" data-cy="summary-disqualified-reason">· {{ disqualifiedReasonText }}</span>
          <CrmStageAgeChip
            v-if="showStatusAge"
            :stage="lead.status"
            :entered-at="lead.stage_entered_at"
            :created-at="lead.created_at"
            :stale-days="leadStagesStore.byName(lead.status)?.stale_days"
            size="sm"
          />
        </CrmSummaryItem>
        <!-- Score chip (band icon + name in its colour, the number after it)
             + its "how is this calculated" trigger, then the manual Sales
             Ready mark beside it (FR-CRM-007's override). -->
        <CrmSummaryItem
          :label="showScore ? t('crm.components.recordDetail.score') : t('crm.leads.detail.salesReadyBadge')"
          :icon="showScore ? 'material-symbols:speed-outline' : 'material-symbols:star-outline'"
          data-cy="summary-score"
        >
          <template #label-suffix>
            <UTooltip v-if="showFitNudge" :text="t('crm.leads.detail.fitNudge', { count: fitGaps.length }, fitGaps.length)">
              <button
                type="button"
                class="cursor-pointer rounded-full bg-white px-1.5 text-xs leading-4 font-normal text-(--color-primary) ring-1 ring-(--color-primary)/30 hover:bg-(--color-primary-bg) focus-visible:outline-2 focus-visible:outline-(--color-primary)"
                :aria-label="t('crm.leads.detail.fitNudge', { count: fitGaps.length }, fitGaps.length)"
                data-cy="lead-fit-nudge"
                @click="goToFitFacts"
              >
                {{ t('crm.leads.detail.fitNudgeShort', { count: fitGaps.length }, fitGaps.length) }}
              </button>
            </UTooltip>
          </template>
          <span v-if="showScore" class="flex items-center gap-1" data-cy="lead-score-header">
            <!-- The chip itself opens "How is this calculated?" (no separate
                 ⓘ button, so Sales Ready fits on the same line). -->
            <CrmLeadScorePopover :lead="lead">
              <button
                type="button"
                class="cursor-pointer rounded-full hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-(--color-primary)"
                :title="t('crm.leads.detail.scoreBreakdownTitle')"
                data-cy="lead-score-breakdown-toggle"
              >
                <CrmLeadScoreChip :lead="lead" data-cy="lead-score-badge" />
                <span class="sr-only">{{ t('crm.leads.detail.scoreBreakdownTitle') }}</span>
              </button>
            </CrmLeadScorePopover>
          </span>
          <!-- One line: unmarked reads "Sales Ready?" (a quiet question to
               click), marked reads "Sales Ready" so the state is plain. -->
          <UTooltip v-if="canToggleSalesReady" :text="lead.sales_ready ? t('crm.leads.detail.unmarkSql') : t('crm.leads.detail.markSql')">
            <UButton
              size="xs"
              :color="lead.sales_ready ? 'success' : 'neutral'"
              :variant="lead.sales_ready ? 'soft' : 'ghost'"
              :icon="lead.sales_ready ? 'material-symbols:star' : 'material-symbols:star-outline'"
              :label="lead.sales_ready ? t('crm.leads.detail.salesReadyBadge') : t('crm.leads.detail.markSqlShort')"
              :aria-label="lead.sales_ready ? t('crm.leads.detail.unmarkSql') : t('crm.leads.detail.markSql')"
              :aria-pressed="Boolean(lead.sales_ready)"
              :loading="salesReadySaving"
              class="px-1 text-xs"
              :data-cy="lead.sales_ready ? 'lead-unmark-sales-ready' : 'lead-mark-sales-ready'"
              @click="onSetSalesReady(!lead.sales_ready)"
            />
          </UTooltip>
          <UBadge v-else-if="lead.sales_ready" size="sm" color="success" variant="soft" icon="material-symbols:star" data-cy="lead-sales-ready-badge">
            {{ t('crm.leads.detail.salesReadyBadge') }}
          </UBadge>
          <span v-else-if="!showScore" class="text-(--color-gray)">-</span>
        </CrmSummaryItem>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.owner')"
          icon="material-symbols:person-outline"
          :tone="lead.assigned_to ? 'default' : 'muted'"
          :value="lead.assigned_to ? teamMembersStore.nameById(lead.assigned_to) : t('crm.components.recordDetail.unassigned')"
          data-cy="summary-owner"
        />
        <!-- This person's Contact record (set when a Potential Customer
             converted into this Lead; Convert to Deal reuses it). -->
        <CrmSummaryItem
          v-if="lead.contact_id"
          :label="t('crm.leads.detail.contact')"
          icon="material-symbols:contact-page-outline"
          phone-secondary
          data-cy="summary-contact"
        >
          <NuxtLink :to="`/crm/contacts/${lead.contact_id}`" class="min-w-0 truncate text-(--color-primary) hover:underline" data-cy="summary-contact-link">
            {{ linkedContactName }}
          </NuxtLink>
        </CrmSummaryItem>
        <CrmSummaryItem :label="t('crm.components.recordDetail.source')" icon="material-symbols:call-received" :value="lead.source || '-'" phone-secondary data-cy="summary-source" />
        <CrmSummaryItem
          :label="t('crm.leads.detail.age.label')"
          icon="material-symbols:hourglass-top"
          phone-secondary
          :title="t('crm.leads.detail.age.createdOn', { date: dateTimeFormat(lead.created_at) })"
          :value="durationInWords(ageInfo.ageHours)"
          data-cy="summary-age"
        >
          <!-- Speed to lead beside the label: "Not contacted" (coloured by
               how late it is) or how soon the first contact came. Only the
               pill carries the colour; the age itself stays plain. -->
          <template #label-suffix>
            <UBadge
              size="sm"
              variant="subtle"
              :color="ageContactColor"
              class="px-1.5 py-0 text-xs leading-4"
              data-cy="summary-age-contact"
            >
              {{ ageContactText }}
            </UBadge>
          </template>
        </CrmSummaryItem>
        <CrmSummaryFollowUp
          :next-task="nextTask"
          :last-activity="lastActivity"
          :can-add-task="canManageLead"
          :can-log="canManageLead"
          @add-task="openAddTask"
          @log-activity="startLogging('call')"
        />
      </template>

      <template #tabs>
        <TabStrip v-model="activeTab" class="mb-4" :items="tabItems" data-cy="lead-tabs" />
      </template>

      <!-- Overview: what to do now (log it, then the record), beside the rail. -->
      <div v-if="activeTab === 'overview'" id="lead-tab-overview">
        <CrmLeadConvertedBanner v-if="lead.converted_deal_id" :deal-id="lead.converted_deal_id" />
        <UAlert
          v-if="!canManageLead"
          color="neutral"
          variant="subtle"
          icon="material-symbols:visibility-outline"
          class="mb-4"
          :title="t('crm.leads.detail.readOnly')"
          data-cy="lead-read-only"
        />
        <CrmDuplicatesNote
          entity="lead"
          :record-id="leadId"
          :email="lead.email"
          :phone="lead.phone"
          :company-id="lead.company_id"
          :linked-contact-id="lead.contact_id"
          :target="{ id: lead.id, name: recordName(lead.name) }"
          :can-edit="canManageLead"
          @merged="refreshLead"
        />

        <ContainerTemplate v-if="canManageLead" class="mb-4">
          <CardTitle class="mb-3">{{ t('crm.leads.detail.logHeading') }}</CardTitle>
          <CrmActivityComposer
            ref="composerRef"
            class="mb-0!"
            related-type="lead"
            :related-id="leadId"
            :success-message="t('crm.leads.detail.addActivitySuccess')"
            @saved="refreshLead"
          />
        </ContainerTemplate>

        <ContainerTemplate>
          <Form @submit="onSave">
            <CardTitle class="mb-4">{{ t('crm.leads.detail.infoHeading') }}</CardTitle>
            <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
              <!-- A read-only viewer sees the values without inputs that
                   look editable but can't save: the fieldsets disable every
                   control inside (More details' toggle stays usable). -->
              <fieldset :disabled="!canManageLead" class="m-0 grid min-w-0 grid-cols-1 gap-3 border-0 p-0 md:col-span-2 md:grid-cols-2" data-cy="lead-main-fields">
                <InputText v-model="form.name" :label="t('crm.leads.detail.fullName')" name="name" rules="required" />
                <div class="flex items-end gap-2">
                  <div class="min-w-0 flex-1">
                    <InputCompanySelect v-model="form.company_id" :label="t('crm.leads.detail.companyName')" name="company_id" />
                  </div>
                  <UTooltip v-if="form.company_id && canManageLead" :text="t('crm.components.companyQuickEdit.open')">
                    <UButton
                      icon="material-symbols:edit-outline"
                      variant="outline"
                      color="neutral"
                      :aria-label="t('crm.components.companyQuickEdit.open')"
                      data-cy="company-quick-edit-open"
                      @click="() => { companyEditOpen = true }"
                    />
                  </UTooltip>
                </div>
                <InputText v-model="form.email" :label="t('crm.leads.detail.email')" name="email">
                  <template #label-suffix><CrmContactAction kind="email" :value="form.email" @used="onContactUsed" /></template>
                </InputText>
                <InputText v-model="form.phone" :label="t('crm.leads.detail.phone')" name="phone">
                  <template #label-suffix><CrmContactAction kind="phone" :value="form.phone" @used="onContactUsed" /></template>
                </InputText>
                <InputText v-model="form.line_id" :label="t('crm.leads.detail.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="lead-line-id">
                  <template #label-suffix><CrmContactAction kind="line" :value="form.line_id" @used="onContactUsed" /></template>
                </InputText>
                <InputSelect v-model="form.source" :options="sourceOptions" :label="t('crm.leads.detail.source')" name="source" rules="required" />
                <CrmReferredByField
                  v-model:type="form.referred_by_type"
                  v-model:id="form.referred_by_id"
                  :source="form.source"
                  :pause-clearing="hydrating"
                />
                <!-- Status lives in the stepper under the header (one click,
                     its own save); the form keeps only the owner. -->
                <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" />
                <div class="md:col-span-2">
                  <CrmRichTextEditor v-model="form.notes" :label="t('crm.leads.detail.background')" name="notes" rows="4" :mentions="false" :hint="false" data-cy="lead-notes" />
                  <p class="mt-1 text-xs text-(--color-gray)">{{ t('crm.leads.detail.backgroundHint') }}</p>
                </div>
              </fieldset>
              <!-- Optional groups, folded while empty. -->
              <CrmMoreDetails ref="moreDetailsRef" :filled="moreDetailsFilled" :fields="MORE_DETAILS_FIELDS" :hint="t('crm.components.recordDetail.moreDetails.leadHint')">
                <fieldset :disabled="!canManageLead" class="m-0 grid min-w-0 grid-cols-1 gap-3 border-0 p-0 md:col-span-2 md:grid-cols-2">
                  <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
                    <InputSelect
                      v-model="form.business_unit"
                      :options="BUSINESS_UNIT_OPTIONS"
                      :label="t('crm.leads.detail.businessUnit')"
                      :placeholder="t('crm.leads.detail.businessUnitPlaceholder')"
                      name="business_unit"
                    />
                    <CrmBusinessUnitItemField
                      v-if="form.business_unit"
                      v-model="form.business_unit_item"
                      :business-unit="form.business_unit"
                      :company-id="form.company_id"
                      :options="businessUnitItemOptions"
                      early-stage
                    />
                  </div>
                  <!-- Fit facts used by lead scoring (job title, decision maker,
                  location, budget). -->
                  <div class="grid grid-cols-1 gap-3 rounded-lg border border-(--color-light-gray-2) p-3 md:col-span-2 md:grid-cols-2" data-cy="lead-scoring-fields">
                    <p class="text-xs text-(--color-gray) md:col-span-2">{{ t('crm.leads.detail.scoringFieldsHelp') }}</p>
                    <InputText v-model="form.job_title" :label="t('crm.leads.detail.jobTitle')" :placeholder="t('crm.leads.detail.jobTitlePlaceholder')" name="job_title" />
                    <InputText v-model="form.location" :label="t('crm.leads.detail.location')" :placeholder="t('crm.leads.detail.locationPlaceholder')" name="location" />
                    <UCheckbox v-model="form.is_decision_maker" :label="t('crm.leads.detail.isDecisionMaker')" data-cy="lead-decision-maker" />
                    <UCheckbox v-model="form.budget_identified" :label="t('crm.leads.detail.budgetIdentified')" data-cy="lead-budget-identified" />
                  </div>
                  <CrmAdAttributionFields v-model="form.attribution" />
                </fieldset>
              </CrmMoreDetails>
            </div>
            <!-- Same sticky save bar as Deal/Company detail; not shown to a
                 read-only viewer (same canManageLead gate as Convert). -->
            <FormSaveBar
              v-if="canManageLead"
              :dirty="dirty"
              :loading="loading"
              :save-label="t('crm.leads.detail.saveChanges')"
              save-data-cy="lead-save"
              @discard="discardChanges"
            />
          </Form>
        </ContainerTemplate>
      </div>

      <!-- Activity: the whole history, the calls and notes logged on the
           Lead beside the engagement signals scoring reads. -->
      <div v-else-if="activeTab === 'activity'" id="lead-tab-activity" class="grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <UCard id="lead-activity">
          <template #header>
            <CardTitle>{{ t('crm.leads.detail.activityTitle') }}</CardTitle>
          </template>
          <!-- A logged call/email/meeting changes the score server-side
               (Behavior and Recency), so the Lead reloads after a save. -->
          <CrmActivityComposer v-if="canManageLead" ref="composerRef" related-type="lead" :related-id="leadId" :success-message="t('crm.leads.detail.addActivitySuccess')" @saved="refreshLead" />
          <CrmActivityTimeline :items="leadActivity" @saved="refreshLead" />
        </UCard>
        <CrmLeadEventsCard :lead-id="leadId" :can-manage="canManageLead" @changed="refreshLead" />
      </div>

      <UCard v-else-if="activeTab === 'tasks'" id="lead-tab-tasks">
        <template #header>
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <CardTitle>{{ t('crm.leads.detail.tasksTitle') }}</CardTitle>
              <UBadge v-if="leadOverdueTaskCount > 0" color="error" variant="subtle">
                {{ t('crm.leads.detail.overdueCount', { count: leadOverdueTaskCount }) }}
              </UBadge>
            </div>
            <ButtonPrimary
              v-if="canManageLead"
              :label="t('crm.leads.detail.addTask')"
              icon="material-symbols:add"
              small
              data-cy="lead-add-task"
              @click="openAddTask"
            />
          </div>
        </template>
        <CrmTaskList :tasks="leadTasks" @edit="openEditTask" />
      </UCard>

      <ContainerTemplate v-else-if="activeTab === 'files'" id="lead-tab-files">
        <div class="mb-4 flex items-center justify-between">
          <CardTitle>{{ t('crm.leads.detail.attachmentsHeading') }}</CardTitle>
          <ButtonPrimary
            v-if="canManageAttachments"
            :label="t('crm.leads.detail.addAttachment')"
            icon="material-symbols:add"
            small
            @click="addAttachmentOpen = true"
          />
        </div>
        <CrmAttachmentList :attachments="leadAttachments" :loading="attachmentsLoading" @remove="onRemoveAttachment" />
      </ContainerTemplate>

      <!-- Deal Outcome Factors: why it was Qualified/Disqualified, plus
           post-closure notes. -->
      <CrmOutcomeTab
        v-else-if="activeTab === 'outcome' && lead"
        id="lead-tab-outcome"
        entity="lead"
        :record-id="leadId"
        :result="leadOutcome"
        :assigned-to="lead.assigned_to"
      />

      <template v-if="activeTab === 'overview'" #rail>
        <CrmNextStepCard
          related-type="lead"
          :related-id="leadId"
          :open-tasks="openTasks"
          :can-add="canManageLead"
          view-all
          @view-all="openTab('tasks')"
        />
        <CrmRecentActivityCard :items="leadActivity" @view-all="openTab('activity')" />
      </template>

      <CrmAddTaskModal
        v-model:open="addTaskOpen"
        :task="editingTask"
        @submit="onSubmitTask"
        @update="onUpdateTask"
      />

      <CrmAddAttachmentModal
        v-model:open="addAttachmentOpen"
        @submit="onAddAttachment"
      />

      <CrmLeadConvertCheckModal
        v-model:open="convertCheckOpen"
        :lead="lead"
        :dirty="dirty"
        :can-edit="canManageLead"
        @confirm="onConvertToDeal"
        @fix="onFixBeforeConvert"
      />

      <CrmConfirmDeleteModal
        v-model:open="confirmDeleteOpen"
        :name="recordName(lead.name)"
        restorable
        @confirm="onDelete"
      />

      <CrmCreateCampaignModal
        v-model:open="createCampaignOpen"
        :targets="campaignTargets"
        :default-type="CAMPAIGN_DEFAULT_TYPE.lead"
        @submit="onSubmitCampaign"
      />

      <CrmCompanyQuickEditModal v-model:open="companyEditOpen" :company-id="form.company_id || null" />
    </CrmRecordDetailLayout>

    <DetailSkeleton v-else-if="recordPending" />
    <NotFoundState v-else :message="t('crm.leads.detail.leadNotFound')" back-to="/crm/leads" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import type { ContactKind } from '~/composables/utils/useContactHref'
import { BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

const { t } = useI18n()
const { leadStatusColor } = useLeadStatusColor()
const { recordName } = useRecordName()
const { dateTimeFormat } = useFormatter()
// Admin-configurable statuses; a Lead on a since-deactivated one keeps it listed.
const leadStagesStore = useLeadStagesStore()

useHead({ title: t('crm.leads.detail.pageTitle') })

const route = useRoute()
const { success, error, info } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const { pending: recordPending, track: trackRecord } = useRecordPending()
const { hasRole } = useRole()
const leadsStore = useLeadsStore()
const attachmentsStore = useAttachmentsStore()
const activitiesStore = useActivitiesStore()
const leadSourcesStore = useLeadSourcesStore()
const teamMembersStore = useTeamMembersStore()
const goBack = useBackNavigation('/crm/leads')

// Matches the backend's POST /attachments RBAC (Admin/Sales Rep/Sales Manager,
// not Operation): internal/routes/routes.go. Same role set as
// SALES_PIPELINE_ROLES, so reuse it rather than re-listing the same roles.
const canManageAttachments = computed(() => hasRole(...SALES_PIPELINE_ROLES))
// Matches the backend's PUT/PATCH/convert/DELETE RBAC on /leads/:id (same
// SALES_PIPELINE_ROLES set, Marketing included since 2026-09-23). Anyone
// else (Operation, via a direct link) gets a read-only page.
const canManageLead = computed(() => hasRole(...SALES_PIPELINE_ROLES))

const leadId = Number(route.params.id)
const lead = computed(() => leadsStore.items.find(l => l.id === leadId))

// The linked Contact's name for its summary tile: from the cache, else
// fetched once (a missing or deleted Contact just reads "Contact #id").
const contactsStore = useContactsStore()
const linkedContactName = computed(() => {
  const id = lead.value?.contact_id
  if (!id) return ''
  const contact = contactsStore.items.find(item => item.id === id)
  return contact ? recordName(contact.name) : t('crm.leads.detail.contactFallback', { id })
})
watch(() => lead.value?.contact_id, (id) => {
  if (id && !contactsStore.items.some(item => item.id === id)) contactsStore.fetchOne(id).catch(() => {})
}, { immediate: true })
// Same rule as the Leads list's Classification column: no "0" badge while
// Lead Scoring is unused.
const { showScore } = useLeadScoreVisibility(() => (lead.value ? [lead.value] : []))

// A logged activity/event or a Sales Ready toggle rescored the Lead
// server-side: reload it (the score popover refetches on the change).
const refreshLead = () => { leadsStore.fetchOne(leadId).catch(() => {}) }

const attachmentsLoading = ref(true)
onMounted(() => {
  leadStagesStore.ensureLoaded()
  // fetchOne, not fetchAll: this page only ever needs this one Lead, and
  // fetchAll's 200-row cache (newest-first) can miss an older one entirely;
  // a Lead past that cutoff would otherwise never load here at all.
  trackRecord(leadsStore.items.some(l => l.id === leadId) ? undefined : leadsStore.fetchOne(leadId).catch(notifyLoadError))
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  attachmentsStore.fetchForRelated('lead', leadId).catch(notifyApiError).finally(() => { attachmentsLoading.value = false })
  activitiesStore.fetchForRelated('lead', leadId).catch(notifyApiError)
})

// A since-deactivated source, or one a Lead converted from an older Prospect
// carried over from the retired Prospect-only list ("LINE OA"), stays
// selectable rather than the field going blank.
const sourceOptions = computed<Select[]>(() => leadSourcesStore.optionsWith(lead.value?.source))

const leadAttachments = computed(() => attachmentsStore.forRelated('lead', leadId))

// The summary strip / right rail: next open task, latest activity (newest
// first; the timeline loads them).
const { openTasks, nextTask, activities: leadActivity, lastActivity } = useRecordFollowUp('lead', leadId)
const { tasks: leadTasks, overdueCount: leadOverdueTaskCount, addTaskOpen, editingTask, openAddTask, openEditTask, onSubmitTask, onUpdateTask } = useTaskList('lead', leadId, 'crm.leads.detail.addTaskSuccess', 'crm.leads.detail.editTaskSuccess')
const addAttachmentOpen = ref(false)

// Tabs (?tab=, so a refresh or a shared link keeps it), like Company detail.
// The rail sits beside the Overview only (design-system §5.6.1).
const LEAD_TABS = ['overview', 'activity', 'tasks', 'files', 'outcome']
const activeTab = useQuerySyncedRef('tab', 'overview', 0, LEAD_TABS)
const tabItems = computed(() => [
  { label: t('crm.leads.detail.tabs.overview'), value: 'overview' },
  { label: t('crm.leads.detail.tabs.activity'), value: 'activity' },
  { label: leadOverdueTaskCount.value > 0 ? `${t('crm.leads.detail.tabs.tasks')} (${leadOverdueTaskCount.value})` : t('crm.leads.detail.tabs.tasks'), value: 'tasks' },
  { label: leadAttachments.value.length > 0 ? `${t('crm.leads.detail.tabs.files')} (${leadAttachments.value.length})` : t('crm.leads.detail.tabs.files'), value: 'files' },
  { label: leadOutcomeNeedsReview.value ? `${t('crm.outcome.tab')} (!)` : t('crm.outcome.tab'), value: 'outcome' },
])

// Deal Outcome Factors: the Lead's outcome is its status's meaning
// (Qualified-/Disqualified-flagged), null otherwise. The tab says "(!)"
// while that outcome has no review yet.
const outcomeReviewsStore = useOutcomeReviewsStore()
const leadOutcome = computed<OutcomeResult | null>(() => {
  if (!lead.value) return null
  if (leadStagesStore.isQualifiedStage(lead.value.status)) return 'qualified'
  if (leadStagesStore.isDisqualifiedStage(lead.value.status)) return 'disqualified'
  return null
})
const leadOutcomeNeedsReview = computed(() => {
  const result = leadOutcome.value
  if (!result || !outcomeReviewsStore.reviewsLoaded('lead', leadId)) return false
  return !outcomeReviewsStore.reviewsFor('lead', leadId).some(r => r.result === result)
})
watch(leadOutcome, (result) => {
  if (result) outcomeReviewsStore.fetchReviews('lead', leadId).catch(() => {})
}, { immediate: true })
// The rail's "All tasks" / "View all activity": switch tab, then move focus
// to it (focusSection) so a keyboard user lands where the page went.
const openTab = async (tab: string) => {
  activeTab.value = tab
  await nextTick()
  focusSection(`lead-tab-${tab}`)
}

// ---- Header ---------------------------------------------------------------

const isConverted = computed(() => Boolean(lead.value?.converted_deal_id))
const isDisqualified = computed(() => Boolean(lead.value && leadStagesStore.isDisqualifiedStage(lead.value.status)))

const confirmDeleteOpen = ref(false)
const convertCheckOpen = ref(false)

// Single-record "Add to Campaign" entry point (FR-CRM-112).
const { createCampaignOpen, campaignTargets, onSubmitCampaign, openCampaignModal: openCampaignModalFor } = useCampaignTargeting(
  { create: 'crm.leads.index.campaignCreateSuccess', add: 'crm.leads.index.campaignAddSuccess' },
)
const openCampaignModal = () => {
  if (lead.value) openCampaignModalFor([{ type: 'lead', id: lead.value.id, name: lead.value.name, opted_out: lead.value.marketing_consent === false }])
}

const headerActions = computed<CrmHeaderAction[]>(() => {
  if (!lead.value) return []
  const actions: CrmHeaderAction[] = []
  if (lead.value.converted_deal_id) {
    actions.push({ key: 'view-deal', label: t('crm.leads.index.actions.viewDeal'), icon: 'material-symbols:open-in-new', to: `/crm/deals/${lead.value.converted_deal_id}`, primary: true, dataCy: 'lead-view-deal' })
  } else if (canManageLead.value && !isDisqualified.value) {
    actions.push({ key: 'convert', label: t('crm.leads.detail.convertToDeal'), icon: 'material-symbols:swap-horiz', onSelect: () => { convertCheckOpen.value = true }, primary: true, dataCy: 'lead-convert' })
  }
  if (canManageLead.value) {
    actions.push({ key: 'campaign', label: t('crm.components.campaignBulkActionBar.addToCampaign'), icon: 'material-symbols:campaign-outline', onSelect: openCampaignModal, overflow: true, dataCy: 'lead-add-to-campaign' })
    actions.push({ key: 'delete', label: t('crm.leads.detail.delete'), icon: 'material-symbols:delete-outline', onSelect: () => { confirmDeleteOpen.value = true }, overflow: true, color: 'error', dataCy: 'lead-delete' })
  }
  return actions
})

// ---- Status stepper -------------------------------------------------------

// The active statuses in the Admin's order, plus the Lead's own if it has
// since been deactivated (else it'd have no step to show as current).
const stepperStages = computed<LeadStage[]>(() => {
  const active = leadStagesStore.activeStages
  const current = lead.value?.status
  if (!current || active.some(s => s.name === current)) return active
  const own = leadStagesStore.byName(current)
  return [...active, own ?? { id: 0, name: current, sort_order: Number.MAX_SAFE_INTEGER, is_active: false, is_qualified_stage: false, is_disqualified_stage: false, is_parked_stage: false, created_at: new Date(0) }]
})
// A converted Lead's status is history: the work is on the Deal now.
const canChangeStatus = computed(() => canManageLead.value && !isConverted.value)
const statusLockedReason = computed(() => {
  if (!canManageLead.value) return t('crm.leads.detail.statusStepper.readOnly')
  if (isConverted.value) return t('crm.leads.detail.statusStepper.converted')
  return undefined
})
const statusMoving = ref(false)
const { move: moveStatus } = useLeadStatusMove()
const onSelectStatus = async (status: string) => {
  if (!lead.value || statusMoving.value) return
  statusMoving.value = true
  try {
    await moveStatus(lead.value, status)
  } finally {
    statusMoving.value = false
  }
}

// ---- Summary --------------------------------------------------------------

const { reasonLabel } = useLeadDisqualifyReasons()
const disqualifiedReasonText = computed(() => (isDisqualified.value ? reasonLabel(lead.value?.disqualified_reason) : ''))
// Days in the current status, amber past its stale threshold, while the Lead
// is still being worked (not converted, not Disqualified).
const showStatusAge = computed(() => !isConverted.value && !isDisqualified.value)

// Speed to lead: how long it has existed, and how fast it was first touched.
const durationInWords = useDurationInWords()
const firstActivityAt = computed(() => {
  const list = leadActivity.value
  return list.length ? list[list.length - 1]!.created_at : null
})
const ageInfo = computed(() => {
  const current = lead.value
  if (!current) return leadAgeInfo(new Date(), null, false)
  const waiting = !current.converted_deal_id && leadStagesStore.meaningOf(current.status) === 'normal'
  return leadAgeInfo(current.created_at, firstActivityAt.value, waiting)
})
const ageContactText = computed(() => {
  const gap = ageInfo.value.firstContactHours
  return gap === null ? t('crm.leads.detail.age.noContact') : t('crm.leads.detail.age.firstContact', { gap: durationInWords(gap) })
})
const ageContactColor = computed<BadgeColor>(() => {
  const tone = ageInfo.value.tone
  if (tone === 'error') return 'error'
  if (tone === 'warning') return 'warning'
  return 'neutral'
})

// The manual Sales Ready mark: a one-key PATCH, so unsaved edits in the form
// below stay unsaved (and unsent) instead of riding along.
const canToggleSalesReady = computed(() => canManageLead.value && !isConverted.value)
const salesReadySaving = ref(false)
const onSetSalesReady = async (salesReady: boolean) => {
  if (!lead.value || salesReadySaving.value) return
  salesReadySaving.value = true
  try {
    await leadsStore.patch(lead.value.id, { sales_ready: salesReady })
    success(t(salesReady ? 'crm.leads.detail.markSqlSuccess' : 'crm.leads.detail.unmarkSqlSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    salesReadySaving.value = false
  }
}

// Fit facts the score can't count yet (saved values): a nudge under the
// score that opens More details at the first empty one.
const FIT_FIELDS = ['job_title', 'location', 'is_decision_maker', 'budget_identified'] as const
const fitGaps = computed(() => {
  const current = lead.value
  if (!current) return []
  return FIT_FIELDS.filter(field => !current[field])
})
const showFitNudge = computed(() => showScore.value && canManageLead.value && !isConverted.value && !isDisqualified.value && fitGaps.value.length > 0)
const moreDetailsRef = ref<{ open: boolean } | null>(null)
const focusField = (name: string) => {
  const input = document.querySelector<HTMLElement>(`[name="${name}"]`)
    ?? document.querySelector<HTMLElement>(`[data-cy="lead-${name === 'is_decision_maker' ? 'decision-maker' : 'budget-identified'}"]`)
  input?.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  input?.focus({ preventScroll: true })
}
const goToFitFacts = async () => {
  activeTab.value = 'overview'
  await nextTick()
  if (moreDetailsRef.value) moreDetailsRef.value.open = true
  await nextTick()
  focusField(fitGaps.value[0] ?? 'job_title')
}

// ---- Contact actions → "Log this?" ----------------------------------------

const hasContactRoute = computed(() => Boolean(lead.value && (contactHref('phone', lead.value.phone) || contactHref('email', lead.value.email) || contactHref('line', lead.value.line_id))))
const composerRef = ref<{ start: (type: ActivityType) => void } | null>(null)
const CONTACT_ACTIVITY: Record<ContactKind, ActivityType> = { phone: 'call', email: 'email', line: 'note' }
const startLogging = async (type: ActivityType) => {
  if (activeTab.value !== 'overview' && activeTab.value !== 'activity') activeTab.value = 'overview'
  await nextTick()
  composerRef.value?.start(type)
}
const onContactUsed = (kind: ContactKind) => {
  if (!canManageLead.value) return
  info(t(`crm.leads.detail.logPrompt.${kind}`), {
    label: t('crm.leads.detail.logPrompt.action'),
    onClick: () => { startLogging(CONTACT_ACTIVITY[kind]) },
  })
}

// ---- Convert, delete ------------------------------------------------------

const onConvertToDeal = () => {
  if (!lead.value) return
  convertCheckOpen.value = false
  navigateTo(`/crm/deals/create?lead_id=${lead.value.id}`)
}
const onFixBeforeConvert = async (field: string) => {
  convertCheckOpen.value = false
  activeTab.value = 'overview'
  await nextTick()
  focusField(field)
}

const router = useRouter()
const { notifyDeletedWithUndo } = useUndoDelete()
const onDelete = async () => {
  if (!lead.value) return
  const { id, name } = lead.value
  try {
    await leadsStore.remove(id)
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return
  }
  confirmDeleteOpen.value = false
  // Leaving on purpose: unsaved edits went with the record.
  markClean()
  notifyDeletedWithUndo({ id, name: recordName(name), restore: restoreId => leadsStore.restore(restoreId), onRestored: () => { router.push(`/crm/leads/${id}`) } })
  navigateTo('/crm/leads')
}

// ---- Attachments ----------------------------------------------------------

const onAddAttachment = async (payload: AttachmentFormSubmit) => {
  try {
    await attachmentsStore.addFromForm('lead', leadId, payload)
    success(t('crm.leads.detail.addAttachmentSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const onRemoveAttachment = async (id: number) => {
  try {
    await attachmentsStore.remove(id)
    success(t('crm.leads.detail.removeAttachmentSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}

// ---- Form -----------------------------------------------------------------

const companyEditOpen = ref(false)
const form = reactive({
  name: lead.value?.name || '',
  company_id: lead.value?.company_id ?? null as number | null,
  email: lead.value?.email || '',
  phone: lead.value?.phone || '',
  line_id: lead.value?.line_id || '',
  source: lead.value?.source || '',
  assigned_to: lead.value?.assigned_to ? String(lead.value.assigned_to) : '',
  business_unit: (lead.value?.business_unit || '') as BusinessUnit | '',
  business_unit_item: lead.value?.business_unit_item || '',
  notes: lead.value?.notes || '',
  referred_by_type: lead.value?.referred_by_type || '',
  referred_by_id: lead.value?.referred_by_id ? String(lead.value.referred_by_id) : '',
  job_title: lead.value?.job_title || '',
  location: lead.value?.location || '',
  is_decision_maker: lead.value?.is_decision_maker ?? false,
  budget_identified: lead.value?.budget_identified ?? false,
  attribution: adAttributionOf(lead.value),
})

// Re-baselined (markClean) once each loaded Lead has been hydrated into the
// form below, and after every successful save.
const { markClean, dirty } = useUnsavedChangesGuard(() => form)

// Business Unit, the scoring facts and ad attribution: folded behind
// "More details" while empty.
const MORE_DETAILS_FIELDS = ['business_unit', 'business_unit_item', 'job_title', 'location', ...AD_ATTRIBUTION_FIELD_NAMES]
const moreDetailsFilled = computed(() => Boolean(form.business_unit || form.job_title || form.location || form.is_decision_maker || form.budget_identified)
  || hasAdAttribution(form.attribution))

// Lead loads asynchronously (fetched on mount), so the form is (re)populated
// once the record arrives instead of only at setup time. `hydrating` (a ref,
// so it can also be passed reactively as CrmReferredByField's pause-clearing
// prop) suppresses the business_unit watcher below during this; otherwise
// setting business_unit/referred_by_type here would immediately wipe
// business_unit_item/referred_by_id set alongside them, same pattern as
// pages/crm/deals/[id]/index.vue.
const hydrating = ref(false)
const hydrate = (value: Lead) => {
  hydrating.value = true
  form.name = value.name
  form.company_id = value.company_id ?? null
  form.email = value.email
  form.phone = value.phone
  form.line_id = value.line_id || ''
  form.source = value.source
  form.assigned_to = value.assigned_to ? String(value.assigned_to) : ''
  form.business_unit = value.business_unit || ''
  form.business_unit_item = value.business_unit_item || ''
  form.notes = value.notes
  form.referred_by_type = value.referred_by_type || ''
  form.referred_by_id = value.referred_by_id ? String(value.referred_by_id) : ''
  form.job_title = value.job_title || ''
  form.location = value.location || ''
  form.is_decision_maker = value.is_decision_maker ?? false
  form.budget_identified = value.budget_identified ?? false
  form.attribution = adAttributionOf(value)
  nextTick(() => {
    hydrating.value = false
    markClean()
  })
}
// The record changes under the form for other reasons too (a status move, a
// Sales Ready toggle, a rescore after logging an activity). With unsaved
// edits in the form those stay: only an untouched form follows the record.
// Discard re-hydrates on request.
watch(lead, (value) => {
  if (value && !dirty.value) hydrate(value)
}, { immediate: true })

// Discard (the save bar): back to the saved record.
const discardChanges = () => {
  if (lead.value) hydrate(lead.value)
}

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  toRef(form, 'company_id'),
  toRef(form, 'business_unit_item'),
  () => hydrating.value,
)

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

// PUT /leads/:id overwrites every field (not a partial update), so Save
// sends the whole form, plus the stored status (moved by the stepper, not
// this form). sales_ready and disqualified_reason are left out: omitted =
// kept.
const formPayload = (current: Lead): LeadUpdatePayload => ({
  name: form.name,
  company_id: form.company_id,
  email: form.email,
  phone: form.phone,
  line_id: form.line_id.trim() || null,
  source: form.source as LeadSource,
  status: current.status,
  assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
  business_unit: form.business_unit || null,
  business_unit_item: form.business_unit_item || null,
  notes: form.notes,
  ...toReferredByPayload(form),
  job_title: form.job_title,
  location: form.location,
  is_decision_maker: form.is_decision_maker,
  budget_identified: form.budget_identified,
  // Rendered by CrmAdAttributionFields, so this form owns them (omitted = kept).
  ...adAttributionPayload(form.attribution),
})

const onSave = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  if (!lead.value) return
  try {
    await leadsStore.update(lead.value.id, formPayload(lead.value))
    markClean()
    success(t('crm.leads.detail.updateSuccess'))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})
</script>
