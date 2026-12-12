<template>
  <div class="p-5">
    <CrmRecordDetailLayout v-if="lead">
      <template #header>
        <PageHeader :title="lead.name" @back="goBack()">
          <UBadge v-if="lead.sales_ready" size="sm" color="success" variant="outline" icon="material-symbols:star" data-cy="lead-sales-ready-badge">
            {{ t('crm.leads.detail.salesReadyBadge') }}
          </UBadge>
          <CrmMarketingConsent entity="lead" :record="lead" />
          <CrmAdCampaignBadge :campaign-id="lead.ad_campaign_id" />

          <template #actions>
            <div class="flex flex-wrap gap-2">
              <!-- FR-CRM-007's manual "sales-ready" override: the only classification
              a rep can set directly; mql/none stay entirely score-driven. Both this
              and Convert to Deal are Sales-pipeline actions (backend-enforced too,
              PUT/convert on /leads/:id; see internal/routes/routes.go). Marketing
              has had them too since 2026-09-23; Operation can still reach this
              page read-only via a direct link, without these buttons. -->
              <ButtonPrimary
                v-if="canManageLead && !lead.sales_ready"
                :label="t('crm.leads.detail.markSql')"
                icon="material-symbols:star-outline"
                outline
                data-cy="lead-mark-sales-ready"
                @click="onSetSalesReady(true)"
              />
              <ButtonPrimary
                v-else-if="canManageLead"
                :label="t('crm.leads.detail.unmarkSql')"
                icon="material-symbols:star"
                outline
                data-cy="lead-unmark-sales-ready"
                @click="onSetSalesReady(false)"
              />
              <ButtonPrimary
                v-if="lead.converted_deal_id"
                :label="t('crm.leads.index.actions.viewDeal')"
                icon="material-symbols:open-in-new"
                @click="navigateTo(`/crm/deals/${lead.converted_deal_id}`)"
              />
              <ButtonPrimary
                v-else-if="canManageLead && !leadStagesStore.isDisqualifiedStage(lead.status)"
                :label="t('crm.leads.detail.convertToDeal')"
                icon="material-symbols:swap-horiz"
                @click="requestConvert"
              />
              <ButtonPrimary
                :label="t('crm.components.campaignBulkActionBar.addToCampaign')"
                icon="material-symbols:campaign-outline"
                outline
                @click="openCampaignModal"
              />
            </div>
          </template>
        </PageHeader>
      </template>

      <template #summary>
        <CrmSummaryItem :label="t('crm.components.recordDetail.status')" icon="material-symbols:flag-outline" data-cy="summary-status">
          <UBadge size="sm" :color="leadStatusColor(lead.status)" variant="subtle">{{ lead.status }}</UBadge>
        </CrmSummaryItem>
        <!-- Score chip (band icon + name in its colour, the number after it)
             + its "how is this calculated" trigger, grouped tightly so the
             icon reads as an affordance on the score. -->
        <CrmSummaryItem v-if="showScore" :label="t('crm.components.recordDetail.score')" icon="material-symbols:speed-outline" data-cy="summary-score">
          <span class="flex items-center gap-1" data-cy="lead-score-header">
            <CrmLeadScoreChip :lead="lead" data-cy="lead-score-badge" />
            <CrmLeadScorePopover :lead="lead" />
          </span>
        </CrmSummaryItem>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.owner')"
          icon="material-symbols:person-outline"
          :tone="lead.assigned_to ? 'default' : 'muted'"
          :value="lead.assigned_to ? teamMembersStore.nameById(lead.assigned_to) : t('crm.components.recordDetail.unassigned')"
          data-cy="summary-owner"
        />
        <CrmSummaryItem :label="t('crm.components.recordDetail.source')" icon="material-symbols:call-received" :value="lead.source || '-'" data-cy="summary-source" />
        <CrmSummaryFollowUp :next-task="nextTask" :last-activity="lastActivity" />
      </template>

      <ContainerTemplate>
        <Form @submit="onSave">
          <CardTitle class="mb-4">{{ t('crm.leads.detail.infoHeading') }}</CardTitle>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <InputText v-model="form.name" :label="t('crm.leads.detail.fullName')" name="name" rules="required" />
            <div class="flex items-end gap-2">
              <div class="min-w-0 flex-1">
                <InputCompanySelect v-model="form.company_id" :label="t('crm.leads.detail.companyName')" name="company_id" />
              </div>
              <UTooltip v-if="form.company_id" :text="t('crm.components.companyQuickEdit.open')">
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
              <template #label-suffix><CrmContactAction kind="email" :value="form.email" /></template>
            </InputText>
            <InputText v-model="form.phone" :label="t('crm.leads.detail.phone')" name="phone">
              <template #label-suffix><CrmContactAction kind="phone" :value="form.phone" /></template>
            </InputText>
            <InputText v-model="form.line_id" :label="t('crm.leads.detail.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="lead-line-id">
              <template #label-suffix><CrmContactAction kind="line" :value="form.line_id" /></template>
            </InputText>
            <InputSelect v-model="form.source" :options="sourceOptions" :label="t('crm.leads.detail.source')" name="source" rules="required" />
            <CrmReferredByField
              v-model:type="form.referred_by_type"
              v-model:id="form.referred_by_id"
              :source="form.source"
              :pause-clearing="hydrating"
            />
            <InputSelect
              v-model="form.status"
              :options="statusOptions"
              :label="t('crm.leads.detail.status')"
              name="status"
              rules="required"
            />
            <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" />
            <div class="md:col-span-2">
              <InputTextarea v-model="form.notes" :label="t('crm.leads.detail.notes')" name="notes" rows="4" autoresize />
            </div>
            <!-- Optional groups, folded while empty. -->
            <CrmMoreDetails :filled="moreDetailsFilled" :fields="MORE_DETAILS_FIELDS" :hint="t('crm.components.recordDetail.moreDetails.leadHint')">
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
            </CrmMoreDetails>
          </div>
          <!-- Same sticky save bar as Deal/Company detail. Hidden (not left to
               403 on submit) for a read-only viewer (Operation, via a direct
               link); same canManageLead gate as Mark SQL/Convert to Deal. -->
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

      <!-- Same Activity + Tasks pair as Contact/Prospect detail, so the calls
           and follow-ups worked on a Lead before it converts live on it. -->
      <div class="mt-4 grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <UCard id="lead-activity">
          <template #header>
            <div class="flex items-center justify-between">
              <CardTitle>{{ t('crm.leads.detail.activityTitle') }}</CardTitle>
            </div>
          </template>
          <!-- A logged call/email/meeting changes the score server-side
               (Behavior and Recency), so the Lead reloads after a save. -->
          <CrmActivityComposer v-if="canManageLead" related-type="lead" :related-id="leadId" :success-message="t('crm.leads.detail.addActivitySuccess')" @saved="refreshLead" />
          <CrmActivityTimeline :items="leadActivity" @saved="refreshLead" />
        </UCard>
        <UCard id="lead-tasks">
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
      </div>

      <ContainerTemplate class="mt-4">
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
        <CrmAttachmentList :attachments="leadAttachments" @remove="onRemoveAttachment" />
      </ContainerTemplate>

      <div class="mt-4">
        <CrmLeadEventsCard :lead-id="leadId" :can-manage="canManageLead" @changed="refreshLead" />
      </div>

      <template #rail>
        <CrmNextStepCard
          related-type="lead"
          :related-id="leadId"
          :open-tasks="openTasks"
          :can-add="canManageLead"
          view-all
          @view-all="scrollToSection('lead-tasks')"
        />
        <CrmRecentActivityCard :items="leadActivity" @view-all="scrollToSection('lead-activity')" />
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

      <CrmConfirmDeleteModal
        v-model:open="confirmConvertOpen"
        :title="t('crm.leads.detail.confirmConvertToDealTitle')"
        :body="t('crm.leads.detail.confirmConvertToDealBody', { name: lead.name })"
        :confirm-label="t('crm.leads.detail.confirmConvertToDealButton')"
        confirm-color="primary"
        @confirm="onConvertToDeal"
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
import { BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

const { t } = useI18n()
const { leadStatusColor } = useLeadStatusColor()
// Admin-configurable statuses; a Lead on a since-deactivated one keeps it listed.
const leadStagesStore = useLeadStagesStore()
const statusOptions = computed(() => leadStagesStore.optionsWith(form.status))

useHead({ title: t('crm.leads.detail.pageTitle') })

const route = useRoute()
const { success, error } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const { pending: recordPending, track: trackRecord } = useRecordPending()
const { hasRole } = useRole()
const leadsStore = useLeadsStore()
const attachmentsStore = useAttachmentsStore()
const activitiesStore = useActivitiesStore()
const leadSourcesStore = useLeadSourcesStore()
const goBack = useBackNavigation('/crm/leads')

// Matches the backend's POST /attachments RBAC (Admin/Sales Rep/Sales Manager,
// not Operation): internal/routes/routes.go. Same role set as
// SALES_PIPELINE_ROLES, so reuse it rather than re-listing the same roles.
const canManageAttachments = computed(() => hasRole(...SALES_PIPELINE_ROLES))
// Matches the backend's PUT/convert RBAC on /leads/:id (same SALES_PIPELINE_ROLES
// set, Marketing included since 2026-09-23).
const canManageLead = computed(() => hasRole(...SALES_PIPELINE_ROLES))

const leadId = Number(route.params.id)
const lead = computed(() => leadsStore.items.find(l => l.id === leadId))
// Same rule as the Leads list's Classification column: no "0" badge while
// Lead Scoring is unused.
const { showScore } = useLeadScoreVisibility(() => (lead.value ? [lead.value] : []))


// A logged activity/event or a Sales Ready toggle rescored the Lead
// server-side: reload it (the score popover refetches on the change).
const refreshLead = () => { leadsStore.fetchOne(leadId).catch(() => {}) }

onMounted(() => {
  leadStagesStore.ensureLoaded()
  // fetchOne, not fetchAll: this page only ever needs this one Lead, and
  // fetchAll's 200-row cache (newest-first) can miss an older one entirely;
  // a Lead past that cutoff would otherwise never load here at all.
  trackRecord(leadsStore.items.some(l => l.id === leadId) ? undefined : leadsStore.fetchOne(leadId).catch(notifyLoadError))
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
  attachmentsStore.fetchForRelated('lead', leadId).catch(notifyApiError)
  activitiesStore.fetchForRelated('lead', leadId).catch(notifyApiError)
})

// A since-deactivated source, or one a Lead converted from an older Prospect
// carried over from the retired Prospect-only list ("LINE OA"), stays
// selectable rather than the field going blank.
const sourceOptions = computed<Select[]>(() => leadSourcesStore.optionsWith(lead.value?.source))

const leadAttachments = computed(() => attachmentsStore.forRelated('lead', leadId))

// The summary strip / right rail: next open task, latest activity (newest
// first; the timeline below loads them).
const { openTasks, nextTask, activities: leadActivity, lastActivity } = useRecordFollowUp('lead', leadId)
const teamMembersStore = useTeamMembersStore()
const scrollToSection = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const { tasks: leadTasks, overdueCount: leadOverdueTaskCount, addTaskOpen, editingTask, openAddTask, openEditTask, onSubmitTask, onUpdateTask } = useTaskList('lead', leadId, 'crm.leads.detail.addTaskSuccess', 'crm.leads.detail.editTaskSuccess')
const addAttachmentOpen = ref(false)
const { open: confirmConvertOpen, request: requestConvert, close: closeConvertConfirm } = useConfirmGate()

// Single-record "Add to Campaign" entry point (FR-CRM-112).
const { createCampaignOpen, campaignTargets, onSubmitCampaign, openCampaignModal: openCampaignModalFor } = useCampaignTargeting(
  { create: 'crm.leads.index.campaignCreateSuccess', add: 'crm.leads.index.campaignAddSuccess' },
)
const openCampaignModal = () => {
  if (lead.value) openCampaignModalFor([{ type: 'lead', id: lead.value.id, name: lead.value.name, opted_out: lead.value.marketing_consent === false }])
}

const onConvertToDeal = () => {
  if (!lead.value) return
  closeConvertConfirm()
  navigateTo(`/crm/deals/create?lead_id=${lead.value.id}`)
}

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

const companyEditOpen = ref(false)
const form = reactive({
  name: lead.value?.name || '',
  company_id: lead.value?.company_id ?? null as number | null,
  email: lead.value?.email || '',
  phone: lead.value?.phone || '',
  line_id: lead.value?.line_id || '',
  source: lead.value?.source || '',
  status: lead.value?.status || leadStagesStore.defaultStatus,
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
// form below, and after every successful save/Mark SQL.
const { markClean, dirty } = useUnsavedChangesGuard(() => form)

// Business Unit, the scoring facts and ad attribution: folded behind
// "More details" while empty.
const MORE_DETAILS_FIELDS = ['business_unit', 'business_unit_item', 'job_title', 'location', ...AD_ATTRIBUTION_FIELD_NAMES]
const moreDetailsFilled = computed(() => Boolean(form.business_unit || form.job_title || form.location || form.is_decision_maker || form.budget_identified)
  || hasAdAttribution(form.attribution))

// Lead loads asynchronously now (fetched on mount), so the form is (re)populated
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
  form.status = value.status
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
watch(lead, (value) => {
  if (value) hydrate(value)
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

// PUT /leads/:id overwrites every field (not a partial update), so both
// Save and Mark SQL send the whole form.
const formPayload = (): LeadUpdatePayload => ({
  name: form.name,
  company_id: form.company_id,
  email: form.email,
  phone: form.phone,
  line_id: form.line_id.trim() || null,
  source: form.source as LeadSource,
  status: form.status,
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
    await leadsStore.update(lead.value.id, formPayload())
    markClean()
    success(t('crm.leads.detail.updateSuccess'))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})

// FR-CRM-007's manual Sales Ready mark (classification stays "sql" while it's
// set, whatever the score). Sends the whole form like Save: PUT overwrites.
const onSetSalesReady = async (salesReady: boolean) => {
  if (!lead.value) return
  try {
    await leadsStore.update(lead.value.id, { ...formPayload(), sales_ready: salesReady })
    markClean()
    success(t(salesReady ? 'crm.leads.detail.markSqlSuccess' : 'crm.leads.detail.unmarkSqlSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  }
}
</script>
