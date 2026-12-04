<template>
  <UModal :open="open" :title="criterion ? t('admin.pipelineConfig.leadScoring.editTitle') : t('admin.pipelineConfig.leadScoring.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.name" :label="t('admin.pipelineConfig.leadScoring.name')" name="name" rules="required" />
          <InputSelect v-model="form.field" :label="t('admin.pipelineConfig.leadScoring.field')" name="field" :options="fieldOptions" rules="required" data-cy="criterion-field" />

          <InputSelect
            v-if="spec.categories.length > 1"
            v-model="form.category"
            :label="t('admin.pipelineConfig.leadScoring.category')"
            name="category"
            :options="categoryOptions"
            rules="required"
            data-cy="criterion-category"
          />
          <p class="-mt-1 text-xs text-(--color-gray)" data-cy="criterion-category-hint">
            {{ t('admin.pipelineConfig.leadScoring.categoryHint', { part: t(`leadScoring.categories.${form.category}.name`) }) }}
            {{ t(`leadScoring.categories.${form.category}.short`) }}
          </p>

          <InputSelect
            v-if="matchOptions"
            v-model="form.match_value"
            :label="spec.match === 'event' ? t('admin.pipelineConfig.leadScoring.eventType') : t('admin.pipelineConfig.leadScoring.matchValue')"
            name="match_value"
            :options="matchOptions"
            rules="required"
            data-cy="criterion-match"
          />
          <InputText
            v-else-if="spec.match === 'text'"
            v-model="form.match_value"
            :label="t('admin.pipelineConfig.leadScoring.matchValue')"
            :placeholder="t(`admin.pipelineConfig.leadScoring.matchPlaceholder.${form.field}`)"
            name="match_value"
            rules="required"
          />

          <!-- Occurrences: every time (decayed) or once at N+ times. -->
          <div v-if="spec.threshold === 'occurrences'" class="flex flex-col gap-2">
            <URadioGroup
              v-model="countMode"
              :items="countModeOptions"
              :legend="t('admin.pipelineConfig.leadScoring.countMode')"
              data-cy="criterion-count-mode"
            />
            <InputText
              v-if="countMode === 'atLeast'"
              v-model.number="form.threshold"
              type="number"
              :label="t('admin.pipelineConfig.leadScoring.thresholdLabel.occurrences')"
              name="threshold"
              rules="required|integer|min_value:1|max_value:3650"
            />
          </div>
          <InputText
            v-else-if="spec.threshold !== 'none'"
            v-model.number="form.threshold"
            type="number"
            :label="t(`admin.pipelineConfig.leadScoring.thresholdLabel.${spec.threshold}`)"
            name="threshold"
            :rules="`required|integer|min_value:${spec.minThreshold ?? 1}|max_value:3650`"
          />

          <div>
            <InputText
              v-model.number="form.weight"
              type="number"
              :label="perOccurrence ? t('admin.pipelineConfig.leadScoring.weightPerActivity') : t('admin.pipelineConfig.leadScoring.weight')"
              name="weight"
              rules="required|integer|not_one_of:0"
            />
            <p class="mt-1 text-xs text-(--color-gray)">
              {{ perOccurrence ? t('admin.pipelineConfig.leadScoring.weightPerActivityHelp') : t('admin.pipelineConfig.leadScoring.weightHelp') }}
            </p>
          </div>

          <div>
            <InputSelect
              v-model="trackModel"
              :label="t('admin.pipelineConfig.leadScoring.track')"
              name="track"
              :options="trackOptions"
              data-cy="criterion-track"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.leadScoring.trackHelp') }}</p>
          </div>
          <UCheckbox v-if="criterion" v-model="form.is_active" :label="t('admin.pipelineConfig.stages.isActive')" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('admin.pipelineConfig.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('admin.pipelineConfig.save')" :loading="loading" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { BUSINESS_UNIT_OPTIONS } from '~/constants/mockData/deals'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  // Passing an existing LeadScoringCriterion switches this into edit mode.
  criterion?: LeadScoringCriterion | null
}>()

type CriterionPayload = LeadScoringCriterionUpdatePayload & { is_active: boolean }

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: CriterionPayload]
}>()

const leadSourcesStore = useLeadSourcesStore()
// Lead statuses are Admin-configurable (same list as the Leads list).
const leadStagesStore = useLeadStagesStore()
onMounted(() => { leadStagesStore.ensureLoaded() })
const companySizeOptionsStore = useCompanySizeOptionsStore()
const revenueSizeOptionsStore = useRevenueSizeOptionsStore()
const industryOptionsStore = useIndustryOptionsStore()
const { eventLabel } = useLeadScoringLabels()

// Closed set (mirrors the API's models.LeadScoringFields), listed part by
// part with the default part named in each label.
const fieldOptions = computed<Select[]>(() => LEAD_SCORING_FIELD_KEYS.map(field => ({
  label: `${t(`leadScoring.categories.${LEAD_SCORING_FIELDS[field].categories[0]}.name`)} · ${t(`leadScoring.fieldNames.${field}`)}`,
  value: field,
})))

const emptyForm = (): CriterionPayload => ({
  name: props.criterion?.name ?? '',
  field: props.criterion?.field ?? 'event',
  category: props.criterion ? leadScoringCategoryOf(props.criterion) : 'behavior',
  match_value: props.criterion?.match_value ?? '',
  weight: props.criterion?.weight ?? 0,
  threshold: props.criterion?.threshold ?? 0,
  track: props.criterion?.track ?? '',
  is_active: props.criterion?.is_active ?? true,
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const spec = computed(() => LEAD_SCORING_FIELDS[form.field] ?? LEAD_SCORING_FIELDS.event)
const perOccurrence = computed(() => spec.value.threshold === 'occurrences' && !(form.threshold >= 1))

const categoryOptions = computed<Select[]>(() => spec.value.categories.map(c => ({ label: t(`leadScoring.categories.${c}.name`), value: c })))
const trackOptions = computed<Select[]>(() => [
  { label: t('leadScoring.tracks.none'), value: 'none' },
  { label: t('leadScoring.tracks.marketing'), value: 'marketing' },
  { label: t('leadScoring.tracks.sales'), value: 'sales' },
])

// The select can't hold an empty value, so "neither" is 'none' in the UI.
const trackModel = computed({
  get: () => form.track || 'none',
  set: (value: string) => { form.track = value === 'none' ? '' : value as LeadScoreTrack },
})

const countMode = computed({
  get: () => (form.threshold >= 1 ? 'atLeast' : 'each'),
  set: (mode: string) => { form.threshold = mode === 'atLeast' ? Math.max(form.threshold, 2) : 0 },
})
const countModeOptions = computed(() => [
  { label: t('admin.pipelineConfig.leadScoring.countEach'), value: 'each' },
  { label: t('admin.pipelineConfig.leadScoring.countAtLeast'), value: 'atLeast' },
])

// Keeps a saved value that's no longer offered (a deactivated source, say)
// selectable rather than silently blanking it.
const withCurrent = (options: Select[]): Select[] =>
  form.match_value && !options.some(o => o.value === form.match_value)
    ? [...options, { label: form.match_value, value: form.match_value }]
    : options

const matchOptions = computed<Select[] | null>(() => {
  switch (spec.value.match) {
    case 'source': return withCurrent(leadSourcesStore.activeOptions)
    case 'status': return withCurrent(leadStagesStore.activeOptions)
    case 'businessUnit': return withCurrent(BUSINESS_UNIT_OPTIONS)
    case 'companySize': return withCurrent(companySizeOptionsStore.activeOptions)
    case 'companyRevenue': return withCurrent(revenueSizeOptionsStore.activeOptions)
    case 'industry': return withCurrent(industryOptionsStore.activeOptions)
    case 'event': return LEAD_EVENT_TYPE_KEYS.map(type => ({ label: eventLabel(type), value: type }))
    default: return null
  }
})

// A changed field resets what depends on it — but not while the form is
// just being reset to the record being edited.
const isInitial = () => {
  const initial = emptyForm()
  return form.field === initial.field && form.match_value === initial.match_value
}
watch(() => form.field, (field, previous) => {
  if (previous === undefined || isInitial()) return
  const next = LEAD_SCORING_FIELDS[field]
  if (LEAD_SCORING_FIELDS[previous]?.match !== next.match) form.match_value = ''
  if (!next.categories.includes(form.category)) form.category = next.categories[0] ?? 'fit'
  form.threshold = next.threshold === 'none' || next.threshold === 'occurrences' ? 0 : (next.minThreshold ?? 1)
  form.track = leadScoringDefaultTrack(field, form.match_value)
})
// An event's default track follows the chosen event type.
watch(() => form.match_value, (value) => {
  if (form.field === 'event' && !isInitial()) form.track = leadScoringDefaultTrack('event', value)
})

watch(() => props.open, (isOpen) => {
  if (!isOpen) return
  for (const store of [leadSourcesStore, companySizeOptionsStore, revenueSizeOptionsStore, industryOptionsStore]) {
    if (!store.items.length) store.fetchAll().catch(() => {})
  }
}, { immediate: true })

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Awaits the caller's save: Save spins until it lands, the guard turns away
// a second click, and the dialog stays open (form intact) if the handler
// resolves `false` or a submitFailure (a 422's fields land on the inputs).
const submitAndClose = useAwaitableSubmit<[CriterionPayload]>(() => onUpdateOpen(false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    ...form,
    match_value: spec.value.match === 'none' ? '' : form.match_value,
    threshold: spec.value.threshold === 'none' ? 0 : Number(form.threshold) || 0,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
