<template>
  <!-- What the customer needs, written once: a Lead and the Deal it becomes
  share the same brief (GET/PUT /leads|deals/:id/brief). -->
  <ContainerTemplate data-cy="project-brief">
    <div class="mb-4">
      <CardTitle>{{ t('scoping.brief.title') }}</CardTitle>
      <p class="text-xs text-(--color-gray)">{{ t(entity === 'lead' ? 'scoping.brief.leadHint' : 'scoping.brief.dealHint') }}</p>
    </div>

    <div v-if="loading" class="grid grid-cols-1 gap-3 md:grid-cols-2" data-cy="project-brief-loading">
      <USkeleton v-for="n in 4" :key="n" class="h-20 w-full rounded-lg" />
    </div>
    <TableEmpty v-else-if="failed" icon="material-symbols:cloud-off-outline" :title="t('global.genericError')" :action-label="t('global.retry')" data-cy-suffix="-brief" @action="load" />
    <Form v-else @submit="onSave">
      <fieldset :disabled="!canEdit" class="m-0 grid min-w-0 grid-cols-1 gap-3 border-0 p-0 md:grid-cols-2">
        <InputTextarea v-model="form.problem" class="md:col-span-2" :label="t('scoping.brief.problem')" :placeholder="t('scoping.brief.problemPlaceholder')" name="problem" rows="2" autoresize maxrows="8" :rules="longText" data-cy="brief-problem" />
        <CrmChipPicker v-model="form.work_types" :options="workTypeOptions" :label="t('scoping.brief.workTypes')" :disabled="!canEdit" data-cy="brief-work-types" />
        <CrmChipPicker v-model="form.platforms" :options="platformOptions" :label="t('scoping.brief.platforms')" :disabled="!canEdit" data-cy="brief-platforms" />
        <InputTextarea v-model="form.features" :label="t('scoping.brief.features')" :placeholder="t('scoping.brief.featuresPlaceholder')" name="features" rows="4" autoresize maxrows="14" :rules="longText" data-cy="brief-features" />
        <InputTextarea v-model="form.integrations" :label="t('scoping.brief.integrations')" :placeholder="t('scoping.brief.integrationsPlaceholder')" name="integrations" rows="4" autoresize maxrows="14" :rules="longText" data-cy="brief-integrations" />
        <InputText v-model="form.budget" :label="t('scoping.brief.budget')" :placeholder="t('scoping.brief.budgetPlaceholder')" name="budget" :rules="shortText" data-cy="brief-budget" />
        <InputDatePicker v-model="form.deadline" :label="t('scoping.brief.deadline')" name="deadline" data-cy="brief-deadline" />
        <InputText v-model="form.decision_maker" :label="t('scoping.brief.decisionMaker')" :placeholder="t('scoping.brief.decisionMakerPlaceholder')" name="decision_maker" :rules="shortText" data-cy="brief-decision-maker" />
        <InputTextarea v-model="form.users" :label="t('scoping.brief.users')" :placeholder="t('scoping.brief.usersPlaceholder')" name="users" rows="1" autoresize maxrows="6" :rules="longText" data-cy="brief-users" />
      </fieldset>
      <FormSaveBar v-if="canEdit" :dirty="dirty" :loading="saving" :save-label="t('scoping.brief.save')" save-data-cy="brief-save" @discard="hydrate" />
    </Form>
  </ContainerTemplate>
</template>

<script setup lang="ts">
import type { SubmissionContext } from 'vee-validate'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ entity: 'lead' | 'deal', recordId: number, canEdit: boolean }>()
// The brief as stored, after loading it and after every save.
const emit = defineEmits<{ loaded: [brief: ProjectBrief | null], saved: [brief: ProjectBrief] }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const scopingStore = useScopingStore()
const { workTypeOptions, platformOptions } = useScopingLabels()

const longText = `max:${SCOPING_LIMITS.brief_text}`
const shortText = `max:${SCOPING_LIMITS.brief_short}`

const brief = ref<ProjectBrief | null>(null)
const valuesOf = (value: ProjectBrief | null) => ({
  problem: value?.problem ?? '',
  features: value?.features ?? '',
  users: value?.users ?? '',
  work_types: [...value?.work_types ?? []],
  platforms: [...value?.platforms ?? []],
  integrations: value?.integrations ?? '',
  budget: value?.budget ?? '',
  deadline: value?.deadline ?? '',
  decision_maker: value?.decision_maker ?? '',
})
const form = reactive(valuesOf(null))
const { dirty, markClean } = useUnsavedChangesGuard(() => form)
const hydrate = () => {
  Object.assign(form, valuesOf(brief.value))
  markClean()
}

const loading = ref(true)
const failed = ref(false)
const load = async () => {
  loading.value = true
  failed.value = false
  try {
    brief.value = await scopingStore.fetchBrief(props.entity, props.recordId)
    hydrate()
    emit('loaded', brief.value)
  } catch (err) {
    failed.value = true
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(load)

const { loading: saving, guard } = useSubmitGuard()
const onSave = guard(async (values: Record<string, unknown>, { setErrors }: SubmissionContext) => {
  try {
    brief.value = await scopingStore.saveBrief(props.entity, props.recordId, { ...form, deadline: form.deadline || null })
    hydrate()
    success(t('scoping.brief.saved'))
    emit('saved', brief.value)
  } catch (err) {
    showFormErrors(err, setErrors, values)
  }
})
</script>
