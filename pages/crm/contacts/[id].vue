<template>
  <div class="p-5">
    <CrmRecordDetailLayout v-if="contact">
      <template #header>
        <PageHeader :title="contact.name" @back="goBack()">
          <UBadge v-if="contact.is_primary" color="primary" variant="subtle">{{ t('crm.contacts.detail.primaryBadge') }}</UBadge>
          <UBadge v-for="tag in contact.tags" :key="tag" color="neutral" variant="outline">{{ tag }}</UBadge>
          <CrmMarketingConsent entity="contact" :record="contact" />
          <template #actions>
            <div class="flex flex-wrap gap-2">
              <ButtonPrimary
                v-if="canMerge"
                :label="t('crm.components.mergeDuplicates.open')"
                icon="material-symbols:merge"
                outline
                data-cy="contact-merge-open"
                @click="openMerge"
              />
              <ButtonPrimary
                :label="t('crm.components.campaignBulkActionBar.addToCampaign')"
                icon="material-symbols:campaign-outline"
                outline
                data-cy="contact-add-to-campaign"
                @click="openCampaignModal"
              />
            </div>
          </template>
        </PageHeader>
      </template>

      <!-- Company, this Contact's open deals, last contact, next task.
           A Contact has no owner of its own (its Deals do). -->
      <template #summary>
        <CrmSummaryItem :label="t('crm.contacts.detail.company')" icon="material-symbols:domain" data-cy="summary-company">
          <button
            type="button"
            class="max-w-56 cursor-pointer truncate text-left hover:underline"
            :title="t('crm.contacts.detail.viewCompany')"
            data-cy="summary-company-open"
            @click="companyPreviewOpen = true"
          >
            <CrmCompanyLabel :company-id="contact.company_id" />
          </button>
        </CrmSummaryItem>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.openDeals')"
          icon="material-symbols:work-outline"
          :tone="openDeals.length > 0 ? 'default' : 'muted'"
          :value="t('crm.components.recordDetail.openDealsValue', { count: openDeals.length, value: currencyCompact(openDealsValue) })"
          data-cy="summary-open-deals"
        />
        <CrmSummaryFollowUp
          :next-task="nextTask"
          :last-activity="lastActivity"
          last-contact
          can-add-task
          @add-task="openAddTask"
        />
      </template>

      <CrmDuplicatesNote
        entity="contact"
        :record-id="contactId"
        :email="contact.email"
        :phone="contact.phone"
        :company-id="contact.company_id"
        :target="{ id: contact.id, name: contact.name }"
        can-edit
        @merged="contactsStore.fetchOne(contactId).catch(() => {})"
      />

      <ContainerTemplate>
        <Form @submit="onSave">
          <CardTitle class="mb-4">{{ t('crm.contacts.detail.infoHeading') }}</CardTitle>
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <InputText v-model="form.name" :label="t('crm.contacts.detail.fullName')" name="name" rules="required" />
            <InputCompanySelect v-model="form.company_id" :label="t('crm.contacts.detail.company')" name="company_id" rules="required" />
            <InputSelect v-model="form.role_title" :options="roleTitleOptions" :label="t('crm.contacts.detail.roleTitle')" name="role_title" />
            <InputText v-model="form.email" :label="t('crm.contacts.detail.email')" name="email">
              <template #label-suffix><CrmContactAction kind="email" :value="form.email" /></template>
            </InputText>
            <InputText v-model="form.phone" :label="t('crm.contacts.detail.phone')" name="phone">
              <template #label-suffix><CrmContactAction kind="phone" :value="form.phone" /></template>
            </InputText>
            <InputText v-model="form.line_id" :label="t('crm.contacts.detail.lineId')" :placeholder="t('crm.prospects.create.lineIdPlaceholder')" name="line_id" rules="max:64" data-cy="contact-line-id">
              <template #label-suffix><CrmContactAction kind="line" :value="form.line_id" /></template>
            </InputText>
            <InputText v-model="form.tags" :label="t('crm.contacts.detail.tags')" :placeholder="t('crm.contacts.detail.tagsPlaceholder')" name="tags" />
            <UCheckbox v-model="form.is_primary" :label="t('crm.contacts.detail.isPrimary')" />
            <CrmCustomFieldInputs v-model="form.custom_fields" entity="contact" :stored="contact.custom_fields" />
          </div>
          <FormSaveBar
            :dirty="dirty"
            :loading="loading"
            :save-label="t('crm.contacts.detail.saveChanges')"
            save-data-cy="contact-save"
            @discard="discardChanges"
          >
            <ButtonPrimary
              :label="t('crm.contacts.detail.viewCompany')"
              outline
              fit-content
              type="button"
              data-cy="contact-view-company"
              @click="companyPreviewOpen = true"
            />
          </FormSaveBar>
        </Form>
      </ContainerTemplate>

      <!-- Same Activity + Tasks pair as Lead/Potential Customer detail. -->
      <div class="mt-4 grid grid-cols-1 gap-4 2xl:grid-cols-2">
        <UCard id="contact-activity">
          <template #header>
            <div class="flex items-center justify-between">
              <CardTitle>{{ t('crm.contacts.detail.activityTitle') }}</CardTitle>
            </div>
          </template>
          <CrmActivityComposer related-type="contact" :related-id="contactId" :success-message="t('crm.contacts.detail.addActivitySuccess')" />
          <CrmActivityTimeline :items="contactActivity" />
        </UCard>
        <UCard id="contact-tasks">
          <template #header>
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <CardTitle>{{ t('crm.contacts.detail.tasksTitle') }}</CardTitle>
                <UBadge v-if="contactOverdueTaskCount > 0" color="error" variant="subtle">
                  {{ t('crm.contacts.detail.overdueCount', { count: contactOverdueTaskCount }) }}
                </UBadge>
              </div>
              <ButtonPrimary
                :label="t('crm.contacts.detail.addTask')"
                icon="material-symbols:add"
                small
                data-cy="contact-add-task"
                @click="openAddTask"
              />
            </div>
          </template>
          <CrmTaskList :tasks="contactTasks" @edit="openEditTask" />
        </UCard>
      </div>

      <template #rail>
        <CrmNextStepCard
          related-type="contact"
          :related-id="contactId"
          :open-tasks="openTasks"
          can-add
          view-all
          @view-all="focusSection('contact-tasks')"
        />
        <CrmRecentActivityCard :items="contactActivity" @view-all="focusSection('contact-activity')" />
        <UCard data-cy="contact-linked-deals">
          <template #header>
            <div class="flex items-center justify-between">
              <CardTitle>{{ t('crm.contacts.detail.linkedDeals') }}</CardTitle>
              <ButtonPrimary
                v-if="canManageProjects"
                :label="t('crm.contacts.detail.addDeal')"
                icon="material-symbols:add"
                small
                data-cy="contact-add-deal"
                @click="navigateTo({ path: '/crm/deals/create', query: { contact_id: contact.id, company_id: contact.company_id } })"
              />
            </div>
          </template>
          <div v-if="linkedDeals.length === 0" class="text-sm text-(--color-gray)">{{ t('crm.contacts.detail.noLinkedDeals') }}</div>
          <div v-else class="flex flex-col gap-2">
            <TableCardLink
              v-for="deal in linkedDeals"
              :key="deal.id"
              :items="{ path: `/crm/deals/${deal.id}`, label: `${deal.title} · ${deal.stage}` }"
            />
          </div>
        </UCard>
        <UCard data-cy="contact-linked-projects">
          <template #header>
            <div class="flex items-center justify-between">
              <CardTitle>{{ t('crm.contacts.detail.linkedProjects') }}</CardTitle>
              <ButtonPrimary
                v-if="canManageProjects"
                :label="t('crm.contacts.detail.addProject')"
                icon="material-symbols:add"
                small
                data-cy="contact-add-project"
                @click="openAddProject"
              />
            </div>
          </template>
          <div v-if="contactCompanyProjects.length === 0" class="text-sm text-(--color-gray)">{{ t('crm.contacts.detail.noLinkedProjects') }}</div>
          <div v-else class="flex flex-col gap-2">
            <button
              v-for="project in contactCompanyProjects"
              :key="project.id"
              type="button"
              class="flex items-center justify-between rounded-lg border border-(--color-light-gray-2) px-4 py-3 text-left hover:bg-(--color-light-gray-1)"
              @click="openEditProject(project)"
            >
              <div>
                <p class="text-sm font-medium">{{ project.name }}</p>
                <p v-if="project.deal_id" class="text-xs text-(--color-gray)">
                  {{ t('crm.contacts.detail.projectLinkedDeal', { title: dealTitleById(project.deal_id) }) }}
                </p>
                <p class="text-xs text-(--color-gray)">
                  {{ project.target_end_date ? t('crm.contacts.detail.projectTargetEndDate', { date: dateFormat(project.target_end_date.toISOString()) }) : '-' }}
                </p>
              </div>
              <UBadge :color="projectStatusBadgeColor(project.status)" variant="subtle">{{ projectStatusLabel(project.status) }}</UBadge>
            </button>
          </div>
        </UCard>
      </template>
    </CrmRecordDetailLayout>

    <DetailSkeleton v-else-if="recordPending" />
    <NotFoundState v-else :message="t('crm.contacts.detail.contactNotFound')" back-to="/crm/contacts" />

    <CrmAddTaskModal
      v-model:open="addTaskOpen"
      :task="editingTask"
      @submit="onSubmitTask"
      @update="onUpdateTask"
    />

    <CrmAddProjectModal
      v-model:open="addProjectOpen"
      :project="editingProject"
      :company-id="contact?.company_id"
      @submit="onSaveProject"
      @close-job="openCloseJob"
    />

    <CrmCompleteProjectModal
      v-model:open="closeJobOpen"
      :project="closingProject"
      @submit="onCloseJob"
    />

    <CrmCompanyPreviewModal
      v-model:open="companyPreviewOpen"
      :company-id="contact?.company_id ?? null"
    />

    <CrmCreateCampaignModal
      v-model:open="createCampaignOpen"
      :targets="campaignTargets"
      :default-type="CAMPAIGN_DEFAULT_TYPE.contact"
      @submit="onSubmitCampaign"
    />

    <CrmMergeDuplicatesModal
      v-if="canMerge && contact"
      v-model:open="mergeOpen"
      entity="contact"
      :target="contactMergeRecord(contact)"
      :initial-source-ids="mergeInitialIds"
      @merged="reloadAfterMerge"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

const { t } = useI18n()

useHead({ title: t('crm.contacts.detail.pageTitle') })

const route = useRoute()
const { success } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const { pending: recordPending, track: trackRecord } = useRecordPending()
const { parseTags, dateFormat, currencyCompact } = useFormatter()
const { projectStatusBadgeColor, projectStatusLabel } = useProjectStatusColor()
const { hasRole } = useRole()
const contactsStore = useContactsStore()
const dealsStore = useDealsStore()
const projectsStore = useProjectsStore()
const activitiesStore = useActivitiesStore()
const jobTitleOptionsStore = useJobTitleOptionsStore()

const contactId = Number(route.params.id)
const contact = computed(() => contactsStore.items.find(c => c.id === contactId))
const goBack = useBackNavigation('/crm/contacts')
const companyPreviewOpen = ref(false)

// Single-record "Add to Campaign" entry point (FR-CRM-112).
const { createCampaignOpen, campaignTargets, onSubmitCampaign, openCampaignModal: openCampaignModalFor } = useCampaignTargeting(
  { create: 'crm.contacts.index.campaignCreateSuccess', add: 'crm.contacts.index.campaignAddSuccess' },
)
const openCampaignModal = () => {
  if (contact.value) openCampaignModalFor([{ type: 'contact', id: contact.value.id, name: contact.value.name, opted_out: contact.value.marketing_consent === false }])
}

onMounted(() => {
  // fetchOne, not fetchAll: this page only ever needs this one Contact, and
  // fetchAll's 200-row cache (newest-first) can miss an older one entirely;
  // a Contact past that cutoff would otherwise never load here at all.
  trackRecord(contactsStore.items.some(c => c.id === contactId) ? undefined : contactsStore.fetchOne(contactId).catch(notifyLoadError))
  // Companies aren't preloaded here (InputCompanySelect below searches the
  // server as the rep types instead of filtering a capped preloaded list
  // (companiesStore.fetchAll() is capped at 200, newest-first, and can miss
  // an older Company entirely) see api-system-spec.md's NFR-003 note). This
  // Contact's own Company's Deals are fetched scoped, below, once the
  // Contact itself (and so its company_id) resolves.
  if (jobTitleOptionsStore.items.length === 0) jobTitleOptionsStore.fetchAll().catch(notifyApiError)
  activitiesStore.fetchForRelated('contact', contactId).catch(notifyApiError)
})

// A Contact row may hold a role_title value that's since been deactivated (or
// inherited from data written before this feature existed): keep it
// selectable so opening an existing Contact for edit never silently blanks
// the field, even though it won't appear for new Contacts going forward.
const roleTitleOptions = computed<Select[]>(() => {
  const current = contact.value?.role_title
  const active = jobTitleOptionsStore.activeOptions
  if (!current || active.some(o => o.value === current)) return active
  return [...active, { label: current, value: current }]
})

// Project has no contact_id of its own; it only relates to a Company (and
// optionally a Deal), so "this contact's Projects" means the Projects of
// the Company the contact belongs to. Fetched once that company id is known,
// since the contact itself loads asynchronously.
const companyDeals = ref<Deal[]>([])
const fetchCompanyDeals = async (companyId: number) => {
  // Scoped to this Contact's own Company, not a blanket dealsStore.fetchAll()
  //; that cache is capped at 200 rows, newest-first, system-wide (see
  // stores/companies.ts's fetchAll doc), so an older Deal belonging to this
  // Company could otherwise be missing from "linked deals" below even though
  // the Contact page itself loaded fine.
  const { items } = await dealsStore.fetchList({ company_id: companyId, per_page: 200 }).catch((err) => {
    notifyApiError(err)
    return { items: [] as Deal[] }
  })
  companyDeals.value = items
}
watch(() => contact.value?.company_id, (companyId) => {
  if (!companyId) return
  projectsStore.fetchForCompany(companyId).catch(notifyApiError)
  fetchCompanyDeals(companyId)
}, { immediate: true })

// "Merge duplicates…" (Admin/Sales Manager): this Contact survives. The
// record itself came back from the merge (empty fields filled); its deals,
// activities and tasks have grown, so those are re-read.
const { canMerge, mergeOpen, mergeInitialIds, openMerge } = useDetailMerge()
const tasksStore = useTasksStore()
const reloadAfterMerge = () => {
  if (contact.value) fetchCompanyDeals(contact.value.company_id)
  activitiesStore.fetchForRelated('contact', contactId).catch(notifyApiError)
  tasksStore.fetchForRelated('contact', contactId).catch(notifyApiError)
}

const linkedDeals = computed(() => companyDeals.value.filter(d => d.contact_id === contactId))
// A Project's linked deal always belongs to this same Company, so
// companyDeals (fetched above) already covers it, same reasoning as
// pages/crm/companies/[id].vue's own dealTitleById.
const dealTitleById = (dealId: number) => companyDeals.value.find(d => d.id === dealId)?.title ?? `#${dealId}`
// The summary strip / right rail: next open task, latest activity (newest
// first; the timeline below shows them all), this Contact's open deals.
const { openTasks, nextTask, activities: contactActivity, lastActivity } = useRecordFollowUp('contact', contactId)
const { openDeals, openValue: openDealsValue } = useDealMetrics(() => linkedDeals.value)

// Matches the backend's Project Create RBAC (Admin/Sales Rep/Sales Manager, not
// Operation); same role set as SALES_PIPELINE_ROLES, so reuse it. Deal
// create is gated to the same roles, so it also shows the Linked Deals card's
// "Add Deal" button.
const canManageProjects = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const contactCompanyProjects = computed(() => contact.value ? projectsStore.forCompany(contact.value.company_id) : [])

const {
  open: addProjectOpen,
  editing: editingProject,
  openAdd: openAddProject,
  openEdit: openEditProject,
  onSubmit: onSaveProject,
} = useProjectModal(
  computed(() => contact.value?.company_id ?? null),
  'crm.contacts.detail.addProjectSuccess',
  'crm.contacts.detail.updateProjectSuccess',
)

// Close job (note + evidence), from the project modal's button.
const {
  open: closeJobOpen,
  closing: closingProject,
  openClose: openCloseJob,
  onSubmit: onCloseJob,
} = useProjectClosure()

const { tasks: contactTasks, overdueCount: contactOverdueTaskCount, addTaskOpen, editingTask, openAddTask, openEditTask, onSubmitTask, onUpdateTask } = useTaskList('contact', contactId, 'crm.contacts.detail.addTaskSuccess', 'crm.contacts.detail.editTaskSuccess')

const form = reactive({
  name: contact.value?.name || '',
  company_id: contact.value?.company_id ?? null as number | null,
  role_title: contact.value?.role_title || '',
  email: contact.value?.email || '',
  phone: contact.value?.phone || '',
  line_id: contact.value?.line_id || '',
  tags: contact.value?.tags?.join(', ') || '',
  is_primary: contact.value?.is_primary ?? false,
  custom_fields: customFieldFormValues(contact.value?.custom_fields),
})
const { definitions: customFieldDefs } = useCustomFields('contact')

const { markClean, dirty } = useUnsavedChangesGuard(() => form)

// Contact loads asynchronously now (fetched on mount), so the form is (re)populated
// once the record arrives instead of only at setup time.
const hydrate = (value: Contact) => {
  form.name = value.name
  form.company_id = value.company_id
  form.role_title = value.role_title
  form.email = value.email
  form.phone = value.phone
  form.line_id = value.line_id || ''
  form.tags = value.tags?.join(', ') || ''
  form.is_primary = value.is_primary
  form.custom_fields = customFieldFormValues(value.custom_fields)
  // Re-baseline the unsaved-changes guard on every (re)load/save, so a
  // freshly loaded or just-saved record doesn't read as dirty.
  nextTick(markClean)
}
watch(contact, (value) => {
  if (value) hydrate(value)
}, { immediate: true })

// Discard (the save bar): back to the saved record.
const discardChanges = () => {
  if (contact.value) hydrate(contact.value)
}

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

const onSave = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  if (!contact.value) return
  try {
    await contactsStore.update(contact.value.id, {
      name: form.name,
      company_id: form.company_id ?? 0,
      role_title: form.role_title,
      email: form.email,
      phone: form.phone,
      line_id: form.line_id.trim() || null,
      tags: parseTags(form.tags),
      is_primary: form.is_primary,
      custom_fields: customFieldChanges(customFieldDefs.value, form.custom_fields),
    })
    markClean()
    success(t('crm.contacts.detail.updateSuccess'))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})
</script>
