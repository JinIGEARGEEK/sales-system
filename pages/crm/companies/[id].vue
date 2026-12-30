<template>
  <div class="p-5">
    <CrmRecordDetailLayout v-if="company">
      <template #header>
        <PageHeader :title="companyName(company.name)" @back="navigateTo('/crm/companies')">
          <UBadge :color="activeStatusColor(company.status === 'active')" variant="subtle">
            {{ company.status === 'active' ? t('crm.companies.detail.statusActive') : t('crm.companies.detail.statusArchived') }}
          </UBadge>
          <UBadge v-for="tag in company.tags" :key="tag" color="neutral" variant="outline">{{ tag }}</UBadge>
          <template #actions>
            <div class="flex flex-wrap gap-2">
              <ButtonPrimary
                v-if="canMerge"
                :label="t('crm.components.mergeDuplicates.open')"
                outline
                icon="material-symbols:merge"
                data-cy="company-merge-open"
                @click="openMerge"
              />
              <ButtonPrimary :label="t('crm.components.campaignBulkActionBar.addToCampaign')" outline icon="material-symbols:campaign-outline" @click="openCampaignModal" />
            </div>
          </template>
        </PageHeader>
      </template>

      <!-- Replaces the old Overview "Summary" card (contacts, open deals,
           pipeline value, last contact): each figure once, on every tab. -->
      <template #summary>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.openDeals')"
          icon="material-symbols:work-outline"
          :value="t('crm.components.recordDetail.openDealsValue', { count: openDeals.length, value: currencyCompact(openDealsValue) })"
          data-cy="summary-open-deals"
        />
        <CrmSummaryItem
          v-if="outstanding !== null"
          :label="t('crm.components.recordDetail.outstanding')"
          icon="material-symbols:request-quote-outline"
          :tone="outstanding > 0 ? 'warning' : 'muted'"
          :value="outstanding > 0 ? currency(outstanding) : t('crm.components.recordDetail.nothingOutstanding')"
          data-cy="summary-outstanding"
        />
        <CrmSummaryItem :label="t('crm.companies.detail.contactsLabel')" icon="material-symbols:person-outline" :value="String(companyContacts.length)" data-cy="summary-contacts" />
        <CrmSummaryItem :label="t('crm.components.recordDetail.lastContact')" icon="material-symbols:history" data-cy="summary-last-contact">
          <UBadge :color="lastContact.color" variant="subtle" size="sm" class="whitespace-nowrap">{{ lastContact.label }}</UBadge>
        </CrmSummaryItem>
        <CrmSummaryItem
          :label="t('crm.components.recordDetail.nextTask')"
          icon="material-symbols:task-alt"
          :tone="nextTask ? (nextTaskOverdue ? 'error' : 'default') : 'muted'"
          data-cy="summary-next-task"
        >
          <template v-if="nextTask">
            <span class="max-w-56 truncate" :title="nextTask.title">{{ nextTask.title }}</span>
            <span class="text-xs" :class="nextTaskOverdue ? '' : 'text-(--color-gray)'">· {{ dueInWords(nextTask.due_date) }}</span>
          </template>
          <template v-else>{{ t('crm.components.recordDetail.noNextTask') }}</template>
        </CrmSummaryItem>
      </template>

      <template #tabs>
        <TabStrip v-model="activeTab" class="mb-4" :items="tabItems" />
      </template>

      <ContainerTemplate v-if="activeTab === 'overview'">
        <Form @submit="onSave">
          <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
            <InputText v-model="form.name" :label="t('crm.companies.detail.companyName')" name="name" rules="required" />
            <InputCombobox v-model="form.industry" :options="industryOptions" :label="t('crm.companies.detail.industry')" :placeholder="t('crm.companies.detail.industryPlaceholder')" name="industry" />
            <InputText v-model="form.website" :label="t('crm.companies.detail.website')" name="website" />
            <InputText v-model="form.tags" :label="t('crm.companies.detail.tags')" :placeholder="t('crm.companies.detail.tagsPlaceholder')" name="tags" />
            <InputSelect
              v-model="form.status"
              :options="statusOptions"
              :label="t('crm.companies.detail.status')"
              name="status"
              rules="required"
            />
            <InputCombobox
              v-model="form.province"
              :options="[...THAI_PROVINCES]"
              :label="t('crm.companies.detail.province')"
              :placeholder="t('crm.companies.create.provincePlaceholder')"
              name="province"
              rules="max:64"
              data-cy="company-province"
            />
            <div class="md:col-span-2">
              <InputTextarea v-model="form.address" :label="t('crm.companies.detail.address')" name="address" rows="3" autoresize maxrows="6" />
            </div>
            <div class="md:col-span-2">
              <CrmRecordNotesField v-model="form.notes" :label="t('crm.companies.detail.notes')" data-cy="company-notes" />
            </div>
            <CrmCustomFieldInputs v-model="form.custom_fields" entity="company" :stored="company.custom_fields" />
            <!-- The tax/registry/legal/size block, folded while empty. -->
            <CrmMoreDetails :filled="moreDetailsFilled" :fields="MORE_DETAILS_FIELDS" :hint="t('crm.components.recordDetail.moreDetails.companyHint')">
              <CrmCompanyTaxFields
                v-model:tax-id="form.tax_id"
                v-model:branch-code="form.branch_code"
                v-model:postal-code="form.postal_code"
                :exclude-id="companyId"
              >
                <template #tax-id-action>
                  <CrmCompanyRegistryLookup
                    :tax-id="form.tax_id"
                    :form="{ name: form.name, legal_name: form.legal_name, business_category: form.business_category, province: form.province, address: form.address }"
                    @apply="changes => Object.assign(form, changes)"
                    @found="rememberLookup"
                  />
                </template>
              </CrmCompanyTaxFields>
              <InputText v-model="form.legal_name" :label="t('crm.companies.detail.legalName')" name="legal_name" />
              <InputText v-model="form.business_category" :label="t('crm.companies.detail.businessCategory')" name="business_category" rules="max:255" data-cy="company-business-category" />
              <InputSelect v-model="form.size" :options="companySizeOptions" :label="t('crm.companies.detail.companySize')" name="size" />
              <InputSelect v-model="form.revenue_size" :options="revenueSizeOptions" :label="t('crm.companies.detail.revenueSize')" name="revenue_size" />
            </CrmMoreDetails>
          </div>
          <!-- Bottom-of-form submit, same as every other detail page
               (contacts/leads/prospects/tags/users/deals); it used to sit
               in the page header outside this <Form>, which also let it
               fire the PUT past every field's vee-validate rules. -->
          <FormSaveBar
            :dirty="dirty"
            :loading="loading"
            :save-label="t('crm.companies.detail.saveChanges')"
            save-data-cy="company-save"
            @discard="discardChanges"
          />
        </Form>
      </ContainerTemplate>

      <template v-if="activeTab === 'overview'" #rail>
        <CrmNextStepCard
          related-type="company"
          :related-id="companyId"
          :open-tasks="openTasks"
          :can-add="canAddTask"
          view-all
          @view-all="activeTab = 'tasks'"
        />
        <CrmRecentActivityCard :items="companyActivity" @view-all="activeTab = 'activity'" />
        <CrmCompanyRegistryCard :company="company" />
      </template>

      <div v-if="activeTab === 'contacts'">
        <CrmRelatedList
          :title="t('crm.companies.detail.contactsHeading')"
          :items="companyContacts"
          :add-label="t('crm.companies.detail.addContact')"
          :empty-title="t('crm.companies.detail.noContacts')"
          empty-icon="material-symbols:person-outline"
          @add="navigateTo(`/crm/contacts/create?company_id=${company.id}`)"
        >
          <template #row="{ item: contact, rowClass }">
            <NuxtLink :to="`/crm/contacts/${contact.id}`" :class="rowClass">
              <div>
                <p class="flex items-center gap-2 text-sm font-medium">
                  {{ contact.name }}
                  <UBadge v-if="contact.is_primary" color="primary" variant="subtle">{{ t('crm.contacts.index.primaryBadge') }}</UBadge>
                </p>
                <p class="text-xs text-(--color-gray)">{{ contact.role_title }} · {{ contact.email }}</p>
              </div>
              <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
            </NuxtLink>
          </template>
        </CrmRelatedList>
      </div>

      <div v-else-if="activeTab === 'deals'">
        <CrmRelatedList
          :title="t('crm.companies.detail.dealsHeading')"
          :items="companyDeals"
          :add-label="t('crm.companies.detail.addDeal')"
          :empty-title="t('crm.companies.detail.noDeals')"
          empty-icon="material-symbols:work-outline"
          @add="navigateTo(`/crm/deals/create?company_id=${company.id}`)"
        >
          <template #row="{ item: deal, rowClass }">
            <NuxtLink :to="`/crm/deals/${deal.id}`" :class="rowClass">
              <div>
                <p class="text-sm font-medium">{{ deal.title }}</p>
                <p class="text-xs text-(--color-gray)">{{ deal.stage }} · {{ currencyCompact(deal.value) }}</p>
              </div>
              <UIcon name="material-symbols:chevron-right" class="size-5 text-(--color-gray)" />
            </NuxtLink>
          </template>
        </CrmRelatedList>
      </div>

      <div v-else-if="activeTab === 'quotesContracts'">
        <CrmRelatedList
          :title="t('crm.companies.detail.quotesHeading')"
          :items="companyQuotes"
          :empty-title="t('crm.companies.detail.noQuotes')"
          empty-icon="material-symbols:request-quote-outline"
        >
          <template #row="{ item: quote, rowClass }">
            <NuxtLink :to="`/crm/deals/${quote.deal_id}/quotes`" :class="rowClass">
              <div>
                <p class="text-sm font-medium">{{ quote.number || `#${quote.id}` }}</p>
                <p class="text-xs text-(--color-gray)">
                  {{ t('crm.companies.detail.fromDeal', { title: dealTitleById(quote.deal_id) }) }}
                  <template v-if="quote.validity_date"> · {{ t('crm.companies.detail.validUntil', { date: dateFormat(quote.validity_date.toISOString()) }) }}</template>
                </p>
              </div>
              <UBadge :color="quoteStatusBadgeColor(quote.status)" variant="subtle">{{ quoteStatusLabel(quote.status) }}</UBadge>
            </NuxtLink>
          </template>
        </CrmRelatedList>

        <CrmRelatedList
          class="mt-4"
          :title="t('crm.companies.detail.contractsHeading')"
          :items="companyContracts"
          :empty-title="t('crm.companies.detail.noContracts')"
          empty-icon="material-symbols:contract-outline"
        >
          <template #row="{ item: contract, rowClass }">
            <NuxtLink :to="`/crm/deals/${contract.deal_id}/contracts`" :class="rowClass">
              <div>
                <p class="text-sm font-medium">{{ t('crm.companies.detail.fromDeal', { title: dealTitleById(contract.deal_id) }) }}</p>
                <p v-if="contract.signed_date" class="text-xs text-(--color-gray)">{{ dateFormat(contract.signed_date.toISOString()) }}</p>
                <p v-if="contract.end_date" class="text-xs text-(--color-gray)">{{ t('crm.contracts.detail.endsOn', { date: dateFormat(contract.end_date) }) }}</p>
              </div>
              <UBadge :color="contractStatusBadgeColor(contract.effective_status ?? contract.status)" variant="subtle">{{ contractStatusLabel(contract.effective_status ?? contract.status) }}</UBadge>
            </NuxtLink>
          </template>
        </CrmRelatedList>
      </div>

      <div v-else-if="activeTab === 'products'">
        <CrmRelatedList
          :title="t('crm.companies.detail.productsHeading')"
          :items="companyProductRows"
          :item-key="row => row.record.id"
          :add-label="t('crm.companies.detail.addProduct')"
          :empty-title="t('crm.companies.detail.noProducts')"
          empty-icon="material-symbols:inventory-2-outline"
          @add="openAddCustomerProduct"
        >
          <template #row="{ item: { record, renewal }, rowClass }">
            <!-- The row is a button (edit), so the renewal action sits beside it. -->
            <div class="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
              <button type="button" :class="rowClass" @click="openEditCustomerProduct(record)">
                <div class="min-w-0">
                  <p class="text-sm font-medium">{{ record.product.name }}</p>
                  <p class="text-xs text-(--color-gray)">
                    {{ record.product.category || '-' }}
                    <template v-if="record.price !== null || record.billing_cycle">
                      · {{ customerProductPriceLabel(record) }}
                    </template>
                  </p>
                  <p v-if="record.renewal_date" class="text-xs text-(--color-gray)" :data-cy="`customer-product-renewal-${record.id}`">
                    {{ t('crm.companies.detail.renewsOn', { date: dateFormat(record.renewal_date) }) }}
                  </p>
                </div>
                <div class="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <UBadge
                    v-if="renewal"
                    :color="renewal.color"
                    variant="subtle"
                    icon="material-symbols:event-repeat-outline"
                    :data-cy="`customer-product-renewal-badge-${record.id}`"
                  >
                    {{ renewal.label }}
                  </UBadge>
                  <UBadge :color="customerProductStatusBadgeColor(record.status)" variant="subtle">{{ customerProductStatusLabel(record.status) }}</UBadge>
                </div>
              </button>
              <UButton
                v-if="canCreateRenewal && record.status === 'Active'"
                icon="material-symbols:autorenew"
                variant="ghost"
                color="primary"
                size="sm"
                class="shrink-0 self-end sm:self-auto"
                :label="t('crm.companies.detail.createRenewalDeal')"
                :to="renewalDealLink(record)"
                :data-cy="`customer-product-renew-${record.id}`"
              />
            </div>
          </template>
        </CrmRelatedList>

        <CrmAddCustomerProductModal
          v-model:open="addCustomerProductOpen"
          :products="activeProducts"
          :company-id="companyId"
          :record="editingCustomerProduct"
          @submit="onAddCustomerProduct"
          @update="onUpdateCustomerProduct"
        />
      </div>

      <div v-else-if="activeTab === 'projects'">
        <CrmRelatedList
          :title="t('crm.companies.detail.projectsHeading')"
          :items="companyProjects"
          :add-label="canManageProjects ? t('crm.companies.detail.addProject') : undefined"
          :empty-title="t('crm.companies.detail.noProjects')"
          empty-icon="material-symbols:folder-outline"
          @add="openAddProject"
        >
          <template #row="{ item: project, rowClass }">
            <button type="button" :class="rowClass" @click="openEditProject(project)">
              <div>
                <p class="text-sm font-medium">{{ project.name }}</p>
                <p v-if="project.deal_id" class="text-xs text-(--color-gray)">
                  {{ t('crm.companies.detail.projectLinkedDeal', { title: dealTitleById(project.deal_id) }) }}
                </p>
                <p class="text-xs text-(--color-gray)">
                  {{ project.target_end_date ? t('crm.companies.detail.projectTargetEndDate', { date: dateFormat(project.target_end_date.toISOString()) }) : '-' }}
                </p>
              </div>
              <UBadge :color="projectStatusBadgeColor(project.status)" variant="subtle">{{ projectStatusLabel(project.status) }}</UBadge>
            </button>
          </template>
        </CrmRelatedList>

        <CrmAddProjectModal
          v-model:open="addProjectOpen"
          :project="editingProject"
          :company-id="companyId"
          @submit="onSaveProject"
          @close-job="openCloseJob"
        />

        <CrmCompleteProjectModal
          v-model:open="closeJobOpen"
          :project="closingProject"
          @submit="onCloseJob"
        />
      </div>

      <div v-else-if="activeTab === 'activity'">
        <CrmRelatedList
          :title="t('crm.companies.detail.activityFeed')"
        >
          <CrmActivityComposer related-type="company" :related-id="companyId" :success-message="t('crm.companies.detail.addActivitySuccess')" />
          <CrmActivityTimeline :items="companyActivity" />
        </CrmRelatedList>
      </div>

      <div v-else-if="activeTab === 'tasks'">
        <CrmRelatedList
          :title="t('crm.companies.detail.tasksTitle')"
          :add-label="t('crm.companies.detail.addTask')"
          @add="openAddTask"
        >
          <CrmTaskList :tasks="companyTasks" @edit="openEditTask" />
        </CrmRelatedList>

        <CrmAddTaskModal
          v-model:open="addTaskOpen"
          :task="editingTask"
          @submit="onSubmitTask"
          @update="onUpdateTask"
        />
      </div>

      <div v-else-if="activeTab === 'attachments'">
        <CrmRelatedList
          :title="t('crm.companies.detail.attachmentsHeading')"
          :add-label="canManageAttachments ? t('crm.companies.detail.addAttachment') : undefined"
          @add="addAttachmentOpen = true"
        >
          <CrmAttachmentList :attachments="companyAttachments" :loading="attachmentsLoading" @remove="onRemoveAttachment" />
        </CrmRelatedList>

        <CrmAddAttachmentModal
          v-model:open="addAttachmentOpen"
          @submit="onAddAttachment"
        />
      </div>

      <CrmCreateCampaignModal
        v-model:open="createCampaignOpen"
        :targets="campaignTargets"
        :default-type="CAMPAIGN_DEFAULT_TYPE.company"
        @submit="onSubmitCampaign"
      />

      <CrmMergeDuplicatesModal
        v-if="canMerge"
        v-model:open="mergeOpen"
        entity="company"
        :target="companyMergeRecord(company, t('global.unnamedCompany'))"
        :initial-source-ids="mergeInitialIds"
        @merged="reloadAfterMerge"
      />
    </CrmRecordDetailLayout>

    <DetailSkeleton v-else-if="recordPending" />
    <NotFoundState v-else :message="t('crm.companies.detail.companyNotFound')" back-to="/crm/companies" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { THAI_PROVINCES } from '~/constants/thaiProvinces'
import { MANAGER_ROLES, SALES_PIPELINE_ROLES, TASK_ROLES } from '~/constants/roles'
import type { CustomerProductRenewalFields } from '~/stores/customerProducts'

const { t } = useI18n()
const { formOptions: statusOptions } = useRecordStatusOptions()

useHead({ title: t('crm.companies.detail.pageTitle') })

const route = useRoute()
const { parseTags, dateFormat, currency, currencyCompact } = useFormatter()
const { contractStatusBadgeColor, contractStatusLabel } = useContractStatusColor()
const { customerProductStatusBadgeColor, customerProductStatusLabel } = useCustomerProductStatusColor()
const { projectStatusBadgeColor, projectStatusLabel } = useProjectStatusColor()
const { lastContactInfo } = useLastContact()
const { success, error } = useNotify()
const { notifyApiError, notifyLoadError } = useApiErrorNotifier()
const { pending: recordPending, track: trackRecord } = useRecordPending()
const { hasRole } = useRole()
// Matches the backend's Project Create RBAC (Admin/Sales Rep/Sales Manager,
// not Operation); internal/routes/routes.go's companies.Post("/:companyId/projects", ...).
// Same role set as SALES_PIPELINE_ROLES, so reuse it rather than re-listing.
const canManageProjects = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const companiesStore = useCompaniesStore()
const contactsStore = useContactsStore()
const dealsStore = useDealsStore()
const quotesStore = useQuotesStore()
const contractsStore = useContractsStore()
const { quoteStatusBadgeColor, quoteStatusLabel } = useQuoteStatusColor()
const activitiesStore = useActivitiesStore()
const productsStore = useProductsStore()
const customerProductsStore = useCustomerProductsStore()
const projectsStore = useProjectsStore()
const industryOptionsStore = useIndustryOptionsStore()
const companySizeOptionsStore = useCompanySizeOptionsStore()
const revenueSizeOptionsStore = useRevenueSizeOptionsStore()

const companyId = Number(route.params.id)
const company = computed(() => companiesStore.items.find(c => c.id === companyId))

// Single-record "Add to Campaign" entry point (FR-CRM-112): mirrors the
// Companies list's bulk-select flow, but the target array here is always
// this one Company.
const { createCampaignOpen, campaignTargets, onSubmitCampaign, openCampaignModal: openCampaignModalFor } = useCampaignTargeting(
  { create: 'crm.companies.index.campaignCreateSuccess', add: 'crm.companies.index.campaignAddSuccess' },
)
const openCampaignModal = () => {
  if (company.value) openCampaignModalFor([{ type: 'company', id: company.value.id, name: company.value.name }])
}

onMounted(() => {
  // fetchOne, not fetchAll: this page only ever needs this one Company, and
  // fetchAll's 200-row cache (newest-first) can miss an older one entirely;
  // a company past that cutoff would otherwise never load here at all.
  trackRecord(companiesStore.items.some(c => c.id === companyId) ? undefined : companiesStore.fetchOne(companyId).catch(notifyLoadError))
  // Scoped fetches for this Company's own Contacts/Deals, not a blanket
  // fetchAll(); those stores' fetchAll caches are capped at 200 rows,
  // newest-first system-wide (see stores/companies.ts's fetchAll doc), so an
  // older Contact/Deal belonging to this Company could otherwise be missing
  // from its own tab here even though the Company page itself loaded fine.
  fetchCompanyContacts()
  fetchCompanyDeals()
  if (productsStore.items.length === 0) productsStore.fetchAll().catch(notifyApiError)
  if (industryOptionsStore.items.length === 0) industryOptionsStore.fetchAll().catch(notifyApiError)
  if (companySizeOptionsStore.items.length === 0) companySizeOptionsStore.fetchAll().catch(notifyApiError)
  if (revenueSizeOptionsStore.items.length === 0) revenueSizeOptionsStore.fetchAll().catch(notifyApiError)
  activitiesStore.fetchForRelated('company', companyId).catch(notifyApiError)
  customerProductsStore.fetchForCompany(companyId).catch(notifyApiError)
  projectsStore.fetchForCompany(companyId).catch(notifyApiError)
  loadAttachments()
  fetchOutstanding()
})

// Industry is a free-typed combobox (InputCombobox), same as Project's own
// name field; it accepts any string regardless of whether it's in this
// suggestion list, so unlike Size/Revenue Size below there's no need to
// merge in a stale/deactivated current value just to keep it selectable.
const industryOptions = computed(() => industryOptionsStore.activeOptions.map(o => String(o.value)))

// A Company row may hold a size/revenue_size value that's since been
// deactivated (or inherited from data written before this feature
// existed): keep it selectable so opening an existing Company for edit
// never silently blanks the field, even though it won't appear for new
// Companies going forward.
const companySizeOptions = computed<Select[]>(() => {
  const current = company.value?.size
  const active = companySizeOptionsStore.activeOptions
  if (!current || active.some(o => o.value === current)) return active
  return [...active, { label: current, value: current }]
})
const revenueSizeOptions = computed<Select[]>(() => {
  const current = company.value?.revenue_size
  const active = revenueSizeOptionsStore.activeOptions
  if (!current || active.some(o => o.value === current)) return active
  return [...active, { label: current, value: current }]
})

// URL-driven (unlike a plain ref) so a refresh, back-button, or shared link
// lands back on the same tab instead of always resetting to Overview: see
// pages/crm/deals/[id].vue's own tab bar for the equivalent behavior there
// (route-driven via child routes rather than a query param, since Deal's
// tabs are separate page files; Company's tabs all live in this one file, so
// a query param is the lighter-weight way to get the same result).
const COMPANY_TABS = ['overview', 'contacts', 'deals', 'quotesContracts', 'products', 'projects', 'activity', 'tasks', 'attachments']
const activeTab = useQuerySyncedRef('tab', 'overview', 0, COMPANY_TABS)
const tabItems = computed(() => [
  { label: t('crm.companies.detail.tabs.overview'), value: 'overview' },
  { label: t('crm.companies.detail.tabs.contacts'), value: 'contacts' },
  { label: t('crm.companies.detail.tabs.deals'), value: 'deals' },
  { label: t('crm.companies.detail.tabs.quotesContracts'), value: 'quotesContracts' },
  { label: t('crm.companies.detail.tabs.products'), value: 'products' },
  { label: t('crm.companies.detail.tabs.projects'), value: 'projects' },
  { label: t('crm.companies.detail.tabs.activity'), value: 'activity' },
  { label: companyOverdueTaskCount.value > 0 ? `${t('crm.companies.detail.tabs.tasks')} (${companyOverdueTaskCount.value})` : t('crm.companies.detail.tabs.tasks'), value: 'tasks' },
  { label: t('crm.companies.detail.tabs.attachments'), value: 'attachments' },
])

// "Merge duplicates…" (Admin/Sales Manager): this Company survives. After a
// merge its contacts/deals/products/projects/activities/tasks/attachments
// have grown, so every tab's data is re-read (the record itself came back
// from the merge, with its empty fields filled).
const { canMerge, mergeOpen, mergeInitialIds, openMerge } = useDetailMerge()
const tasksStore = useTasksStore()
const reloadAfterMerge = () => {
  fetchOutstanding()
  fetchCompanyContacts()
  fetchCompanyDeals()
  activitiesStore.fetchForRelated('company', companyId).catch(notifyApiError)
  customerProductsStore.fetchForCompany(companyId).catch(notifyApiError)
  projectsStore.fetchForCompany(companyId).catch(notifyApiError)
  loadAttachments()
  tasksStore.fetchForRelated('company', companyId).catch(notifyApiError)
}

const companyContacts = ref<Contact[]>([])
const fetchCompanyContacts = async () => {
  const { items } = await contactsStore.fetchList({ company_id: companyId, per_page: 200 }).catch((err) => {
    notifyApiError(err)
    return { items: [] as Contact[] }
  })
  companyContacts.value = items
}

const companyDeals = ref<Deal[]>([])
const fetchCompanyDeals = async () => {
  const { items } = await dealsStore.fetchList({ company_id: companyId, per_page: 200 }).catch((err) => {
    notifyApiError(err)
    return { items: [] as Deal[] }
  })
  companyDeals.value = items
  // Quotes/Contracts have no company_id filter server-side (only ever fetched
  // scoped to one Deal; GET /deals/:dealId/quotes|contracts), so the new
  // Quotes & Contracts tab below fans out over this Company's own Deals
  // (just fetched above) rather than requiring the rep to open each Deal
  // individually to find them.
  await Promise.all(items.flatMap(deal => [
    quotesStore.fetchForDeal(deal.id).catch(notifyApiError),
    contractsStore.fetchForDeal(deal.id).catch(notifyApiError),
  ]))
}
const companyDealIds = computed(() => new Set(companyDeals.value.map(d => d.id)))
const companyQuotes = computed(() => quotesStore.items.filter(q => companyDealIds.value.has(q.deal_id)))
const companyContracts = computed(() => contractsStore.items.filter(c => companyDealIds.value.has(c.deal_id)))
// Resolves a Project's deal_id (settable at creation, never surfaced anywhere
// afterward until now) to its Deal title for display on the Projects tab:
// a Project's linked Deal always belongs to this same Company, so
// companyDeals (this Company's own deals, fetched above) already covers it.
const dealTitleById = (dealId: number) => companyDeals.value.find(d => d.id === dealId)?.title ?? `#${dealId}`
const { openDeals, openValue: openDealsValue } = useDealMetrics(() => companyDeals.value)
// The summary strip / right rail: next open task, latest activity (newest
// first), last contact.
const { openTasks, nextTask, activities: companyActivity, lastActivity } = useRecordFollowUp('company', companyId)
const lastContact = computed(() => lastContactInfo(lastActivity.value))
const dueInWords = useTaskDueInWords()
const nextTaskOverdue = computed(() => Boolean(nextTask.value) && daysFromToday(nextTask.value!.due_date) < 0)
const canAddTask = computed(() => hasRole(...TASK_ROLES))

// What this Company still owes on its Won Deals: the Outstanding Balance
// report's rows (Admin/Sales Manager only, like the report) for its Deals.
// null (not shown) for anyone else or when the report can't be read.
const outstandingRows = ref<OutstandingBalanceRow[] | null>(null)
const outstanding = computed(() => {
  if (!outstandingRows.value) return null
  return roundSatang(outstandingRows.value
    .filter(row => companyDealIds.value.has(row.deal_id))
    .reduce((sum, row) => sum + Number(row.outstanding_amount || 0), 0))
})
const fetchOutstanding = async () => {
  if (!hasRole(...MANAGER_ROLES)) return
  try {
    const { $api } = useNuxtApp()
    const response = await $api.get<ApiResponse<OutstandingBalanceRow[]>>('/reports/outstanding-balance', { skipErrorRedirect: true })
    outstandingRows.value = response.data.data
  } catch {
    outstandingRows.value = null
  }
}

const { tasks: companyTasks, overdueCount: companyOverdueTaskCount, addTaskOpen, editingTask, openAddTask, openEditTask, onSubmitTask, onUpdateTask } = useTaskList('company', companyId, 'crm.companies.detail.addTaskSuccess', 'crm.companies.detail.editTaskSuccess')

const companyProducts = computed(() => customerProductsStore.forCompany(companyId))
const activeProducts = computed(() => productsStore.items.filter(p => p.is_active))
const addCustomerProductOpen = ref(false)
const editingCustomerProduct = ref<CustomerProduct | null>(null)

const openAddCustomerProduct = () => {
  editingCustomerProduct.value = null
  addCustomerProductOpen.value = true
}

const openEditCustomerProduct = (record: CustomerProduct) => {
  editingCustomerProduct.value = record
  addCustomerProductOpen.value = true
}

// Only Active products renew (that's also all the renewal rule watches), so
// a Churned/Trial record's stale date doesn't raise a countdown badge.
// Only an Active subscription renews.
const RENEWAL_LABEL_KEYS = { past: 'crm.companies.detail.renewalOverdue', today: 'crm.companies.detail.renewsToday', future: 'crm.companies.detail.renewsInDays' }
const companyProductRows = computed(() => companyProducts.value.map(record => ({
  record,
  renewal: record.status === 'Active' ? countdownBadge(record.renewal_date, RENEWAL_LABEL_KEYS, t) : null,
})))
// "Create renewal deal": the create page fills in the rest from the record
// (?renew_product=, useRenewalDealPrefill).
const canCreateRenewal = computed(() => hasRole(...SALES_PIPELINE_ROLES))
const renewalDealLink = (record: CustomerProduct) => ({ path: '/crm/deals/create', query: { company_id: String(companyId), renew_product: String(record.id) } })
const customerProductPriceLabel = (record: CustomerProduct) => {
  const price = record.price !== null ? currency(record.price) : ''
  const cycle = record.billing_cycle ? t(`crm.components.addCustomerProductModal.billingCycleOptions.${record.billing_cycle}`) : ''
  return [price, cycle].filter(Boolean).join(' / ')
}

const onAddCustomerProduct = async (payload: { product_id: number, status: CustomerProductStatus, start_date: Date | null, source_deal_id: number | null } & CustomerProductRenewalFields, product: Product) => {
  try {
    await customerProductsStore.add(companyId, payload, product)
    success(t('crm.companies.detail.addProductSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const onUpdateCustomerProduct = async (payload: { status: CustomerProductStatus, end_date: Date | null } & CustomerProductRenewalFields) => {
  if (!editingCustomerProduct.value) return
  try {
    await customerProductsStore.update(editingCustomerProduct.value.id, payload)
    success(t('crm.companies.detail.updateProductSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return false
  }
}

const companyProjects = computed(() => projectsStore.forCompany(companyId))
const {
  open: addProjectOpen,
  editing: editingProject,
  openAdd: openAddProject,
  openEdit: openEditProject,
  onSubmit: onSaveProject,
} = useProjectModal(companyId, 'crm.companies.detail.addProjectSuccess', 'crm.companies.detail.updateProjectSuccess')

// Close job (note + evidence), from the project modal's button.
const {
  open: closeJobOpen,
  closing: closingProject,
  openClose: openCloseJob,
  onSubmit: onCloseJob,
} = useProjectClosure()

const { companyName } = useCompanyName()


const form = reactive({
  name: company.value?.name || '',
  industry: company.value?.industry || '',
  size: company.value?.size || '',
  revenue_size: company.value?.revenue_size || '',
  website: company.value?.website || '',
  tags: company.value?.tags?.join(', ') || '',
  status: company.value?.status || 'active',
  legal_name: company.value?.legal_name || '',
  address: company.value?.address || '',
  tax_id: company.value?.tax_id || '',
  branch_code: company.value?.branch_code || '',
  postal_code: company.value?.postal_code || '',
  business_category: company.value?.business_category || '',
  province: company.value?.province || '',
  notes: company.value?.notes || '',
  custom_fields: customFieldFormValues(company.value?.custom_fields),
})
const { definitions: customFieldDefs } = useCustomFields('company')

const { markClean, dirty } = useUnsavedChangesGuard(() => form)

// Tax ID / branch / postcode, legal name, business category and size:
// folded behind "More details" while all empty.
const MORE_DETAILS_FIELDS = ['tax_id', 'branch_code', 'postal_code', 'legal_name', 'business_category', 'size', 'revenue_size']
const moreDetailsFilled = computed(() => [form.tax_id, form.branch_code, form.postal_code, form.legal_name, form.business_category, form.size, form.revenue_size]
  .some(value => Boolean(value?.trim())))

// Company loads asynchronously now (fetched on mount), so the form is (re)populated
// once the record arrives instead of only at setup time.
const hydrate = (value: Company) => {
  form.name = value.name
  form.industry = value.industry
  form.size = value.size
  form.revenue_size = value.revenue_size
  form.website = value.website
  form.tags = value.tags?.join(', ') || ''
  form.status = value.status
  form.legal_name = value.legal_name || ''
  form.address = value.address || ''
  form.tax_id = value.tax_id || ''
  form.branch_code = value.branch_code || ''
  form.postal_code = value.postal_code || ''
  form.business_category = value.business_category || ''
  form.province = value.province || ''
  form.notes = value.notes
  form.custom_fields = customFieldFormValues(value.custom_fields)
  // Re-baseline the unsaved-changes guard on every (re)load/save, so a
  // freshly loaded or just-saved record doesn't read as dirty.
  nextTick(markClean)
}
watch(company, (value) => {
  if (value) hydrate(value)
}, { immediate: true })

// Discard (the save bar): back to the saved Company.
const discardChanges = () => {
  if (company.value) hydrate(company.value)
}

const { loading, guard } = useSubmitGuard()
const showFormErrors = useApiFormErrors()

const { remember: rememberLookup, storeIfLookedUp } = useRegistrySnapshotOnSave()

const onSave = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  if (!company.value) return
  try {
    const saved = await companiesStore.update(company.value.id, {
      name: form.name,
      industry: form.industry,
      size: form.size,
      revenue_size: form.revenue_size,
      website: form.website,
      tags: parseTags(form.tags),
      status: form.status as ActiveArchivedStatus,
      legal_name: form.legal_name || null,
      address: form.address || null,
      tax_id: normalizeTaxId(form.tax_id) || null,
      branch_code: form.branch_code || null,
      postal_code: form.postal_code || null,
      business_category: form.business_category.trim() || null,
      province: form.province.trim() || null,
      notes: form.notes,
      custom_fields: customFieldChanges(customFieldDefs.value, form.custom_fields),
    })
    markClean()
    success(t('crm.companies.detail.updateSuccess'))
    await storeIfLookedUp(saved)
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})

const { attachments: companyAttachments, loading: attachmentsLoading, addOpen: addAttachmentOpen, canManage: canManageAttachments, load: loadAttachments, onAdd: onAddAttachment, onRemove: onRemoveAttachment } = useRecordAttachments('company', companyId, { addSuccess: 'crm.companies.detail.addAttachmentSuccess', removeSuccess: 'crm.companies.detail.removeAttachmentSuccess' })
</script>
