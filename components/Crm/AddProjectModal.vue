<template>
  <UModal :open="open" :title="title || (project ? t('crm.components.addProjectModal.editTitle') : t('crm.components.addProjectModal.title'))" :description="description" @update:open="onUpdateOpen">
    <template #body>
      <CrmProjectClosureSummary v-if="project?.status === 'Completed' && project.completed_at" :project="project" class="mb-3" />
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputCompanySelect
            v-if="showCompanyPicker && !project"
            v-model="form.company_id"
            :label="t('crm.components.addProjectModal.company')"
            :placeholder="t('crm.components.addProjectModal.companyPlaceholder')"
            name="company_id"
            rules="required"
          />
          <InputSelect
            v-if="showDealField"
            v-model="form.deal_id"
            :options="dealOptions"
            :label="t('crm.components.addProjectModal.deal')"
            :placeholder="t('crm.components.addProjectModal.dealPlaceholder')"
            name="deal_id"
            :disable="dealOptions.length === 0"
          />
          <!-- deal_id is immutable after creation (no PATCH field for it), so
          edit mode shows it read-only rather than hiding it entirely; this
          was previously the one place capable of showing a Project's linked
          Deal, and it hid that information after creation instead of just
          not letting it be changed. -->
          <div v-else-if="showLinkedDeal">
            <p class="mb-1 text-xs text-(--color-gray)">{{ t('crm.components.addProjectModal.deal') }}</p>
            <NuxtLink :to="`/crm/deals/${project?.deal_id}`" class="text-sm font-medium text-(--color-primary) hover:underline">
              {{ linkedDealTitle }}
            </NuxtLink>
          </div>
          <InputCombobox
            v-if="!productionEditor"
            v-model="form.name"
            :options="projectNameOptions"
            :label="t('crm.components.addProjectModal.name')"
            :placeholder="t('crm.components.addProjectModal.namePlaceholder')"
            name="name"
            rules="required"
          />
          <div>
            <InputSelect v-model="form.status" :options="editableStatusOptions" :label="t('crm.components.addProjectModal.status')" name="status" rules="required" data-cy="project-status" />
            <p v-if="project && project.status !== 'Completed'" class="mt-1 text-xs text-(--color-gray)">{{ t('crm.components.completeProjectModal.statusHint') }}</p>
          </div>
          <InputText v-if="!earlyStage" v-model="form.production_reference" :label="t('crm.components.addProjectModal.productionReference')" name="production_reference" />
          <InputDatePicker v-if="!productionEditor" v-model="form.expected_proposal_date" :label="t('crm.components.addProjectModal.expectedProposalDate')" name="expected_proposal_date" />
          <InputDatePicker v-if="!productionEditor" v-model="form.expected_start_date" :label="t('crm.components.addProjectModal.expectedStartDate')" name="expected_start_date" />
          <InputDatePicker v-if="!productionEditor && !earlyStage" v-model="form.target_end_date" :label="t('crm.components.addProjectModal.targetEndDate')" name="target_end_date" />
          <InputTextarea v-if="!productionEditor" v-model="form.notes" :label="t('crm.components.addProjectModal.notes')" name="notes" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <!-- Hands over to CrmCompleteProjectModal (the parent opens it). -->
        <ButtonPrimary
          v-if="project && closure.canClose.value && closure.isClosable(project)"
          :label="t('crm.components.completeProjectModal.action')"
          icon="material-symbols:task-alt"
          outline
          class="mr-auto"
          data-cy="project-close-job"
          @click="onCloseJob"
        />
        <ButtonPrimary :label="t('crm.components.addProjectModal.cancel')" cancel data-cy="project-cancel" @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('crm.components.addProjectModal.save')" :loading="loading" data-cy="project-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { PROJECT_FIELD_LIMITED_ROLES } from '~/constants/roles'

const { t } = useI18n()
const { projectStatusOptions } = useProjectStatusColor()
// Completed only through Close job (CrmCompleteProjectModal: note +
// evidence); the API 422s a plain PATCH to it. A Completed project keeps it
// listed so the select shows its value, and can move off it (reopen).
const editableStatusOptions = computed(() => projectStatusOptions.value
  .filter(option => option.value !== 'Completed' || props.project?.status === 'Completed'))
const { toDateInputValue } = useFormatter()

const props = defineProps<{
  open: boolean
  // Passing an existing Project switches this into edit mode (prefilled fields,
  // "Update Project" title); the parent decides add vs. update on submit based
  // on whether it's holding a project reference.
  project?: Project | null
  // Only used for a fresh create (e.g. pre-filling from the originating Deal's title).
  defaultName?: string
  // Only used for a fresh create; seeds target_end_date from the
  // originating Deal's own expected_close_date (the Deal-Won/Contract-
  // Signed prompts both already know this and have no other date to offer;
  // still just a starting point, not locked to it afterward).
  defaultTargetEndDate?: Date | null
  // Optional context text shown above the form (e.g. explaining this project
  // links back to the Deal that's being marked Won).
  description?: string
  // Overrides the default "Add Project"/"Edit Project" header.
  title?: string
  // When true, a Company field is shown for a fresh create (e.g. the cross-company
  // Projects list, where there's no company already in context): an
  // InputCompanySelect (search-as-you-type against the server, same as every
  // other Company picker in the app) rather than a preloaded list, so the
  // caller no longer needs to hand over its own array. Omitted entirely in
  // edit mode and wherever the parent already knows the company.
  showCompanyPicker?: boolean
  // The fixed company this Project belongs to, when the parent already knows it
  // (e.g. the Company detail page's Projects tab) and so doesn't pass `companies`.
  // Used only to filter the optional Deal picker below: the parent still decides
  // the actual company_id sent on submit via its own defaultCompanyId fallback.
  companyId?: number | null
  // Set when this create is triggered from a Lead/Prospect's inline "+ Add
  // Project" (CrmBusinessUnitItemField) rather than a Deal's; at that stage
  // there's no Deal to link yet (any Deal the Company already has is
  // unrelated to this not-yet-won opportunity), and PO/target-end-date are
  // production-fulfillment details that don't exist yet either. Hides all
  // three; Name/Status/the two "expected" planning dates/Notes stay, since
  // those are still meaningful this early. Never true in edit mode (this
  // field only ever creates, never edits: see CrmBusinessUnitItemField).
  earlyStage?: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: ProjectModalPayload]
  // "Close job" was clicked: the parent opens CrmCompleteProjectModal.
  closeJob: [project: Project]
}>()

const closure = useProjectClosure()
// Through the unsaved-changes guard: if they keep their edits, stay here.
const onCloseJob = async () => {
  const project = props.project!
  await onUpdateOpen(false)
  await nextTick()
  if (!props.open) emit('closeJob', project)
}

const { hasRole } = useRole()
// Production's PATCH is rejected server-side (internal/handlers/projects.go's
// productionAllowedKeys) if the body contains anything beyond status/
// production_reference; so this role must never even see, let alone submit,
// the other fields on an edit.
const productionEditor = computed(() => hasRole(...PROJECT_FIELD_LIMITED_ROLES) && !!props.project)

const dealsStore = useDealsStore()
const projectsStore = useProjectsStore()
const { notifyApiError } = useApiErrorNotifier()

const emptyForm = () => ({
  company_id: null as number | null,
  deal_id: '',
  name: props.project?.name ?? props.defaultName ?? '',
  status: (props.project?.status ?? 'Not Started') as ProjectStatus,
  production_reference: props.project?.production_reference ?? '',
  target_end_date: props.project?.target_end_date
    ? toDateInputValue(props.project.target_end_date)
    : (props.defaultTargetEndDate ? toDateInputValue(props.defaultTargetEndDate) : ''),
  expected_proposal_date: props.project?.expected_proposal_date ? toDateInputValue(props.project.expected_proposal_date) : '',
  expected_start_date: props.project?.expected_start_date ? toDateInputValue(props.project.expected_start_date) : '',
  notes: props.project?.notes ?? '',
})

// Declared before filterCompanyId below, which reads form.company_id:
// filterCompanyId is used inside an immediate watch further down, which
// evaluates it synchronously right there, so `form` must already exist by
// then, not just by the time the rest of the script has finished running.
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

// Which company to filter the Deal picker by: the one currently picked in the
// Company field when it's shown, otherwise the fixed `companyId` the parent
// already knows (e.g. the Company detail page's Projects tab). No company
// context at all (e.g. the Deal-detail "mark Won" flow, which already knows
// its own deal_id and doesn't need this picker) hides the field entirely.
const filterCompanyId = computed(() => {
  if (props.showCompanyPicker) return form.company_id
  return props.companyId ?? null
})

// Both the picker (fresh create) and its edit-mode read-only counterpart
// below hide for Production (never should've seen a Deal link at all) and
// for earlyStage (no Deal exists yet: see that prop's own doc), on top of
// their own distinct project/filterCompanyId conditions.
const canShowDealInfo = computed(() => !productionEditor.value && !props.earlyStage)
const showDealField = computed(() => !props.project && canShowDealInfo.value && !!filterCompanyId.value)
const showLinkedDeal = computed(() => !!props.project?.deal_id && canShowDealInfo.value)

const linkedDealTitle = computed(() => dealsStore.items.find(d => d.id === props.project?.deal_id)?.title ?? `#${props.project?.deal_id}`)
watch(() => props.project?.deal_id, (dealId) => {
  // dealsStore.fetchAll() (wherever the parent warms it) is capped at 200
  // rows, newest-first (see stores/companies.ts's fetchAll doc): ensure
  // this specific Deal is loaded rather than silently showing "#id" for one
  // that happens to be older/uncached.
  if (dealId && !dealsStore.items.some(d => d.id === dealId)) dealsStore.fetchOne(dealId).catch(notifyApiError)
}, { immediate: true })

// Scoped to filterCompanyId, not the global dealsStore cache; same reason
// as linkedDealTitle above; this is a real picker, so an older Deal missing
// here isn't just a display gap, it's one a rep can never actually pick.
// useScopedFetch guards against a slow request for a previously-selected
// Company resolving after a faster one for the current selection and
// overwriting it with stale results.
const { result: companyDealResults } = useScopedFetch(
  filterCompanyId,
  async (companyId: number) => (await dealsStore.fetchList({ company_id: companyId, per_page: 200 })).items,
  [] as Deal[],
)
const dealOptions = computed(() => companyDealResults.value.map(d => ({ label: d.title, value: String(d.id) })))

// Existing Project names to suggest in the creatable name combobox: scoped
// to the current company when one is known, otherwise the full cross-company
// list (e.g. the standalone Projects page's "Add" flow).
const projectNameOptions = computed(() => projectsStore.projectNames(filterCompanyId.value))

// A Deal picked before switching companies would otherwise belong to the
// wrong company and get submitted anyway: clear it so the field always
// reflects only the currently-selected company's deals.
watch(() => form.company_id, () => {
  form.deal_id = ''
})

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Awaits the caller's save: Save spins until it lands, the guard turns away
// a second click, and the dialog stays open (form intact) if the handler
// resolves `false`/submitFailure() or throws; a submitFailure's 422 fields
// also land on the matching inputs.
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  if (productionEditor.value) {
    await submitAndClose({
      status: form.status,
      production_reference: form.production_reference || null,
    })
    return
  }

  await submitAndClose({
    name: form.name,
    status: form.status,
    production_reference: form.production_reference || null,
    target_end_date: form.target_end_date ? new Date(form.target_end_date) : null,
    expected_proposal_date: form.expected_proposal_date ? new Date(form.expected_proposal_date) : null,
    expected_start_date: form.expected_start_date ? new Date(form.expected_start_date) : null,
    notes: form.notes,
    ...(props.showCompanyPicker && !props.project ? { company_id: form.company_id ?? undefined } : {}),
    ...(!props.project ? { deal_id: form.deal_id ? Number(form.deal_id) : null } : {}),
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
