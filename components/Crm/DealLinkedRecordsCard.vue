<template>
  <UCard data-cy="deal-linked-records">
    <template #header>
      <CardTitle>{{ t('crm.deals.detail.linkedRecords') }}</CardTitle>
    </template>
    <div class="flex flex-col gap-1 text-sm">
      <NuxtLink
        :to="`/crm/companies/${deal.company_id}`"
        class="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1 transition-colors hover:bg-(--color-light-gray-1)"
      >
        <span class="text-(--color-gray)">{{ t('crm.deals.detail.company') }}</span>
        <span class="flex items-center gap-1 font-medium text-(--color-primary)" :class="{ 'italic text-(--color-gray)': companyNameBlank }">
          {{ companyName }}
          <UIcon name="material-symbols:chevron-right" class="size-4" />
        </span>
      </NuxtLink>
      <NuxtLink
        :to="`/crm/contacts/${deal.contact_id}`"
        class="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1 transition-colors hover:bg-(--color-light-gray-1)"
      >
        <span class="text-(--color-gray)">{{ t('crm.deals.detail.contact') }}</span>
        <span class="flex items-center gap-1 font-medium text-(--color-primary)">
          {{ contactName }}
          <UIcon name="material-symbols:chevron-right" class="size-4" />
        </span>
      </NuxtLink>
      <NuxtLink
        v-if="linkedProject"
        :to="`/crm/companies/${deal.company_id}`"
        class="-mx-2 flex items-center justify-between gap-2 rounded-md px-2 py-1 transition-colors hover:bg-(--color-light-gray-1)"
      >
        <span class="text-(--color-gray)">{{ t('crm.deals.detail.project') }}</span>
        <span class="flex items-center gap-1 font-medium text-(--color-primary)">
          {{ linkedProject.name }}
          <UIcon name="material-symbols:chevron-right" class="size-4" />
        </span>
      </NuxtLink>
      <!-- The job behind a Won deal: its status, and Close job (note +
      evidence) for whoever confirms it's delivered, Sales included. -->
      <div v-if="linkedProject" class="flex items-center justify-between gap-2 px-2 py-1" data-cy="deal-project-status">
        <UBadge :color="projectStatusBadgeColor(linkedProject.status)" variant="subtle">{{ projectStatusLabel(linkedProject.status) }}</UBadge>
        <UButton
          v-if="canCloseJobs && isProjectClosable(linkedProject)"
          size="xs"
          variant="outline"
          color="primary"
          icon="material-symbols:task-alt"
          :label="t('crm.components.completeProjectModal.action')"
          data-cy="deal-close-job"
          @click="openCloseJob(linkedProject)"
        />
      </div>
      <CrmProjectClosureSummary v-if="linkedProject?.status === 'Completed' && linkedProject.completed_at" :project="linkedProject" class="mt-1" />
      <div v-else class="flex items-center justify-between gap-2 px-2 py-1">
        <span class="text-(--color-gray)">{{ t('crm.deals.detail.project') }}</span>
        <span class="text-(--color-gray)">{{ deal.status === 'won' ? t('crm.deals.detail.projectNotCreatedYet') : '-' }}</span>
      </div>
    </div>
    <CrmCompleteProjectModal v-model:open="closeJobOpen" :project="closingProject" @submit="onCloseJob" />
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

// A Deal's Company, Contact and Project (with Close job), in the detail
// page's right rail. Loads the Company/Contact by id (the stores' list
// caches are capped at 200 rows, so an older one might be missing) and the
// Company's projects.
const props = defineProps<{ deal: Deal }>()

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const companiesStore = useCompaniesStore()
const contactsStore = useContactsStore()
const projectsStore = useProjectsStore()
const { projectStatusBadgeColor, projectStatusLabel } = useProjectStatusColor()
const {
  isClosable: isProjectClosable,
  canClose: canCloseJobs,
  open: closeJobOpen,
  closing: closingProject,
  openClose: openCloseJob,
  onSubmit: onCloseJob,
} = useProjectClosure()

watch(() => [props.deal.company_id, props.deal.contact_id] as const, ([companyId, contactId]) => {
  if (!companiesStore.items.some(c => c.id === companyId)) companiesStore.fetchOne(companyId).catch(notifyApiError)
  if (!contactsStore.items.some(c => c.id === contactId)) contactsStore.fetchOne(contactId).catch(notifyApiError)
  projectsStore.fetchForCompany(companyId).catch(notifyApiError)
}, { immediate: true })

const linkedProject = computed(() => projectsStore.forDeal(props.deal.id))

const { companyLabelById, isUnnamed: isUnnamedCompany } = useCompanyName()
const linkedCompany = computed(() => companiesStore.items.find(c => c.id === props.deal.company_id))
// A Company converted from a Prospect with no linked company has an empty
// name (backend convert.go); show a muted placeholder instead of a blank link.
const companyNameBlank = computed(() => Boolean(linkedCompany.value) && isUnnamedCompany(linkedCompany.value!.name))
const companyName = computed(() => companyLabelById(props.deal.company_id))
const contactName = computed(() => contactsStore.items.find(c => c.id === props.deal.contact_id)?.name || '-')
</script>
