<template>
  <div class="p-5">
    <AccessGate :can-access="canAccess">
    <div v-if="prospect">
      <PageHeader :title="prospect.name" @back="goBack()">
        <UBadge :color="statusBadgeColor(prospect.status)" variant="subtle">{{ prospect.status }}</UBadge>
        <UBadge v-for="tag in prospect.tags" :key="tag" color="neutral" variant="outline">{{ tag }}</UBadge>
        <CrmMarketingConsent entity="prospect" :record="prospect" />
        <CrmAdCampaignBadge :campaign-id="prospect.ad_campaign_id" />

        <template #actions>
          <div class="flex flex-wrap gap-2">
            <ButtonPrimary
              v-if="prospect.converted_lead_id"
              :label="t('crm.prospects.detail.viewLead')"
              icon="material-symbols:open-in-new"
              data-cy="prospect-view-lead"
              @click="navigateTo(`/crm/leads/${prospect.converted_lead_id}`)"
            />
            <UTooltip v-else-if="prospect.status !== prospectStagesStore.disqualifiedStageName" :text="t('crm.prospects.detail.convertToLeadHint')">
              <ButtonPrimary
                :label="t('crm.prospects.detail.convertToLead')"
                icon="material-symbols:swap-horiz"
                data-cy="prospect-convert"
                @click="requestConvert"
              />
            </UTooltip>
          </div>
        </template>
      </PageHeader>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div class="lg:col-span-3">
          <ContainerTemplate>
            <Form @submit="onSave">
              <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
                <InputText v-model="form.name" :label="t('crm.prospects.detail.fullName')" name="name" rules="required" />
                <div class="flex items-end gap-2">
                  <div class="min-w-0 flex-1">
                    <InputCompanySelect v-model="form.company_id" :label="t('crm.prospects.detail.companyName')" name="company_id" />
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
                <InputText v-model="form.email" :label="t('crm.prospects.detail.email')" name="email">
                  <template #label-suffix><CrmContactAction kind="email" :value="form.email" /></template>
                </InputText>
                <InputText v-model="form.phone" :label="t('crm.prospects.detail.phone')" name="phone">
                  <template #label-suffix><CrmContactAction kind="phone" :value="form.phone" /></template>
                </InputText>
                <InputText v-model="form.line_id" :label="t('crm.prospects.detail.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="prospect-line-id">
                  <template #label-suffix><CrmContactAction kind="line" :value="form.line_id" /></template>
                </InputText>
                <InputSelect v-model="form.source" :options="sourceOptions" :label="t('crm.prospects.detail.source')" name="source" rules="required" />
                <InputSelect
                  v-model="form.status"
                  :options="prospectStagesStore.activeOptions"
                  :label="t('crm.prospects.detail.status')"
                  name="status"
                  rules="required"
                />
                <CrmTeamMemberSelect v-model="form.assigned_to" name="assigned_to" />
                <InputText v-model="form.tags" :label="t('crm.prospects.detail.tags')" :placeholder="t('crm.prospects.detail.tagsPlaceholder')" name="tags" />
                <div class="grid grid-cols-1 gap-3 rounded-lg border border-sky-300 bg-sky-50 p-3 md:col-span-2 md:grid-cols-2">
                  <InputSelect
                    v-model="form.business_unit"
                    :options="BUSINESS_UNIT_OPTIONS"
                    :label="t('crm.prospects.detail.businessUnit')"
                    :placeholder="t('crm.prospects.detail.businessUnitPlaceholder')"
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
                <CrmAdAttributionFields v-model="form.attribution" />
                <div class="md:col-span-2">
                  <InputTextarea v-model="form.notes" :label="t('crm.prospects.detail.notes')" name="notes" rows="4" autoresize />
                </div>
              </div>
              <FormSaveBar
                :dirty="dirty"
                :loading="loading"
                :save-label="t('crm.prospects.detail.saveChanges')"
                save-data-cy="prospect-save"
                @discard="discardChanges"
              >
                <ButtonPrimary
                  v-if="prospect.company_id"
                  :label="t('crm.prospects.detail.viewCompany')"
                  outline
                  fit-content
                  type="button"
                  data-cy="prospect-view-company"
                  @click="companyPreviewOpen = true"
                />
              </FormSaveBar>
            </Form>
          </ContainerTemplate>

        </div>

        <div class="lg:col-span-2">
          <UCard class="mb-4">
            <template #header>
              <div class="flex items-center justify-between">
                <CardTitle>{{ t('crm.prospects.detail.activityTitle') }}</CardTitle>
              </div>
            </template>
            <CrmActivityComposer related-type="prospect" :related-id="prospectId" :success-message="t('crm.prospects.detail.addActivitySuccess')" />
            <CrmActivityTimeline :items="prospectActivity" />
          </UCard>

          <UCard>
            <template #header>
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                  <CardTitle>{{ t('crm.prospects.detail.tasksTitle') }}</CardTitle>
                  <UBadge v-if="prospectOverdueTaskCount > 0" color="error" variant="subtle">
                    {{ t('crm.prospects.detail.overdueCount', { count: prospectOverdueTaskCount }) }}
                  </UBadge>
                </div>
                <ButtonPrimary
                  :label="t('crm.prospects.detail.addTask')"
                  icon="material-symbols:add"
                  small
                  data-cy="prospect-add-task"
                  @click="openAddTask"
                />
              </div>
            </template>
            <CrmTaskList :tasks="prospectTasks" @edit="openEditTask" />
          </UCard>

          <!-- Files sit with Activity and Tasks: the form column is already
               the long one. -->
          <ContainerTemplate class="mt-4">
            <div class="mb-4 flex items-center justify-between">
              <CardTitle>{{ t('crm.leads.detail.attachmentsHeading') }}</CardTitle>
              <ButtonPrimary
                v-if="canManageAttachments"
                :label="t('crm.leads.detail.addAttachment')"
                icon="material-symbols:add"
                small
                data-cy="prospect-add-attachment"
                @click="addAttachmentOpen = true"
              />
            </div>
            <CrmAttachmentList :attachments="prospectAttachments" @remove="onRemoveAttachment" />
          </ContainerTemplate>
        </div>
      </div>
    </div>

    <DetailSkeleton v-else-if="recordPending" />
    <NotFoundState v-else :message="t('crm.prospects.detail.prospectNotFound')" back-to="/crm/prospects" />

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

    <CrmCompanyPreviewModal
      v-model:open="companyPreviewOpen"
      :company-id="prospect?.company_id ?? null"
    />

    <CrmCompanyQuickEditModal v-model:open="companyEditOpen" :company-id="form.company_id || null" />

    <CrmConfirmDeleteModal
      v-model:open="confirmConvertOpen"
      :title="t('crm.prospects.detail.confirmConvertToLeadTitle')"
      :body="t('crm.prospects.detail.confirmConvertToLeadBody', { name: prospect?.name || '' })"
      :confirm-label="t('crm.prospects.detail.confirmConvertToLeadButton')"
      confirm-color="primary"
      @confirm="onConvert"
    />
    </AccessGate>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { BUSINESS_UNIT_OPTIONS } from '~/constants/mockData'
import { PROSPECT_ROLES, SALES_PIPELINE_ROLES } from '~/constants/roles'

const { t } = useI18n()

useHead({ title: t('crm.prospects.detail.pageTitle') })

const route = useRoute()
const { success, error, warning } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const { pending: recordPending, track: trackRecord } = useRecordPending()
// Matches the backend's RequireRoles(Admin, Marketing, Sales Manager) gate on
// /prospects*; same reasoning as pages/crm/prospects/index.vue.
const { canAccess, guardMounted } = usePageAccess(...PROSPECT_ROLES)
const { hasRole } = useRole()
// Matches the backend's POST /attachments RBAC (salesPipelineRoles, Marketing
// included since 2026-09-23): internal/routes/routes.go. Same role set as
// SALES_PIPELINE_ROLES, so reuse it rather than re-listing.
const canManageAttachments = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const prospectsStore = useProspectsStore()
const leadsStore = useLeadsStore()
const attachmentsStore = useAttachmentsStore()
const activitiesStore = useActivitiesStore()
const leadSourcesStore = useLeadSourcesStore()
const prospectStagesStore = useProspectStagesStore()
const { statusBadgeColor } = useProspectStageColor()
const goBack = useBackNavigation('/crm/prospects')
const { parseTags } = useFormatter()

const prospectId = Number(route.params.id)
const prospect = computed(() => prospectsStore.items.find(p => p.id === prospectId))
// Prospects share the Lead source list; one saved before that (or with a
// since-deactivated source) keeps its value selectable.
const sourceOptions = computed<Select[]>(() => leadSourcesStore.optionsWith(prospect.value?.source))

guardMounted(() => {
  // fetchOne, not fetchAll: this page only ever needs this one Prospect, and
  // fetchAll's 200-row cache (newest-first) can miss an older one entirely.
  trackRecord(prospectsStore.items.some(p => p.id === prospectId) ? undefined : prospectsStore.fetchOne(prospectId).catch(notifyLoadError))
  if (leadSourcesStore.items.length === 0) leadSourcesStore.fetchAll().catch(notifyApiError)
  if (prospectStagesStore.items.length === 0) prospectStagesStore.fetchAll().catch(notifyApiError)
  attachmentsStore.fetchForRelated('prospect', prospectId).catch(notifyApiError)
  activitiesStore.fetchForRelated('prospect', prospectId).catch(notifyApiError)
})

const prospectActivity = computed(() => activitiesStore.forRelated('prospect', prospectId))

const prospectAttachments = computed(() => attachmentsStore.forRelated('prospect', prospectId))
const addAttachmentOpen = ref(false)
const companyPreviewOpen = ref(false)

const onAddAttachment = async (payload: AttachmentFormSubmit) => {
  try {
    await attachmentsStore.addFromForm('prospect', prospectId, payload)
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
  name: prospect.value?.name || '',
  company_id: prospect.value?.company_id ?? null as number | null,
  email: prospect.value?.email || '',
  phone: prospect.value?.phone || '',
  line_id: prospect.value?.line_id || '',
  source: prospect.value?.source || '',
  status: prospect.value?.status || 'New',
  assigned_to: prospect.value?.assigned_to ? String(prospect.value.assigned_to) : '',
  business_unit: (prospect.value?.business_unit || '') as BusinessUnit | '',
  business_unit_item: prospect.value?.business_unit_item || '',
  tags: prospect.value?.tags?.join(', ') || '',
  notes: prospect.value?.notes || '',
  attribution: adAttributionOf(prospect.value),
})

// Prospect loads asynchronously (fetched on mount), so the form is
// (re)populated once the record arrives instead of only at setup time.
// `hydrating` suppresses the business_unit watcher below during this; same
// pattern as pages/crm/deals/[id]/index.vue and pages/crm/leads/[id].vue.
// The unsaved-changes guard is re-baselined (markClean) once hydration has
// settled: in the same nextTick, i.e. after the suppressed business_unit
// watcher has had its turn; so loading the record never reads as an edit.
const { markClean, dirty } = useUnsavedChangesGuard(() => form)
let hydrating = false
const hydrate = (value: Prospect) => {
  hydrating = true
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
  form.tags = value.tags?.join(', ') || ''
  form.notes = value.notes
  form.attribution = adAttributionOf(value)
  nextTick(() => {
    hydrating = false
    markClean()
  })
}
watch(prospect, (value) => {
  if (value) hydrate(value)
}, { immediate: true })

// Discard (the save bar): back to the saved record.
const discardChanges = () => {
  if (prospect.value) hydrate(prospect.value)
}

const businessUnitItemOptions = useBusinessUnitItemOptions(
  toRef(form, 'business_unit'),
  toRef(form, 'company_id'),
  toRef(form, 'business_unit_item'),
  () => hydrating,
)

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

const onSave = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  if (!prospect.value) return
  try {
    await prospectsStore.update(prospect.value.id, {
      name: form.name,
      company_id: form.company_id,
      email: form.email,
      phone: form.phone,
      line_id: form.line_id.trim() || null,
      source: form.source,
      status: form.status,
      assigned_to: form.assigned_to ? Number(form.assigned_to) : null,
      business_unit: form.business_unit || null,
      business_unit_item: form.business_unit_item || null,
      tags: parseTags(form.tags),
      notes: form.notes,
      ...adAttributionPayload(form.attribution),
    })
    // Stays on the page after saving; re-baseline so the just-saved values
    // aren't still treated as unsaved edits.
    markClean()
    success(t('crm.prospects.detail.updateSuccess'))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})

const { open: confirmConvertOpen, request: requestConvert, close: closeConvertConfirm } = useConfirmGate()

const onConvert = async () => {
  if (!prospect.value) return
  try {
    const { lead } = await prospectsStore.convert(prospect.value.id, {})
    const converted = prospectsStore.items.find(p => p.id === prospect.value!.id)
    if (converted) converted.converted_lead_id = lead.id
    leadsStore.receiveConverted(lead)
    success(t('crm.prospects.detail.convertSuccess'))
    // The conversion already happened server-side: a "leave without saving?"
    // prompt at this point couldn't undo it, only strand the user here.
    markClean()
    navigateTo(`/crm/leads/${lead.id}`)
  } catch (err) {
    if (getApiErrorCode(err) === 'CONFLICT' && await showAlreadyConverted()) return
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    closeConvertConfirm()
  }
}

// A 409 means someone else converted it since this page loaded. Refetching
// swaps the Convert button for View Lead; the toast links there too. Resolves
// false when the refetch doesn't show a Lead, so the caller toasts as usual.
const showAlreadyConverted = async (): Promise<boolean> => {
  try {
    const { converted_lead_id: leadId } = await prospectsStore.fetchOne(prospectId)
    if (!leadId) return false
    warning(t('crm.prospects.detail.alreadyConverted'), {
      label: t('crm.prospects.detail.viewLead'),
      onClick: () => navigateTo(`/crm/leads/${leadId}`),
    })
    return true
  } catch {
    return false
  }
}

const {
  tasks: prospectTasks,
  overdueCount: prospectOverdueTaskCount,
  addTaskOpen,
  editingTask,
  openAddTask,
  openEditTask,
  onSubmitTask,
  onUpdateTask,
} = useTaskList('prospect', prospectId, 'crm.prospects.detail.addTaskSuccess', 'crm.prospects.detail.editTaskSuccess')
</script>
