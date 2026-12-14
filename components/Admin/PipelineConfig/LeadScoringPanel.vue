<template>
  <!-- The score model: weights, full points, Recency tiers, decay and bands;
  one full PUT /admin/lead-scoring-model. -->
  <UCard class="mb-4" :ui="GLASS_PANEL_UI" data-cy="lead-score-model-card">
    <template #header>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{{ t('admin.pipelineConfig.leadScoring.modelHeading') }}</CardTitle>
        <UButton
          to="/crm/lead-scoring"
          icon="material-symbols:menu-book-outline"
          variant="link"
          color="primary"
          size="sm"
          :label="t('admin.pipelineConfig.leadScoring.guideLink')"
          data-cy="lead-scoring-guide-link"
        />
      </div>
    </template>

    <p class="mb-3 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.leadScoring.modelHelp') }}</p>

    <div class="mb-4 flex flex-wrap items-center gap-2">
      <span class="text-sm">{{ t('admin.pipelineConfig.leadScoring.presets') }}</span>
      <UButton
        v-for="preset in PRESET_KEYS"
        :key="preset"
        size="sm"
        variant="outline"
        color="neutral"
        :label="t(`admin.pipelineConfig.leadScoring.preset.${preset}`)"
        :data-cy="`lead-score-preset-${preset}`"
        @click="applyPreset(preset)"
      />
    </div>

    <Form ref="modelFormRef" @submit="onSubmitModel">
      <!-- Weights -->
      <h3 class="mb-2 text-sm font-medium">{{ t('admin.pipelineConfig.leadScoring.weightsHeading') }}</h3>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <InputText
          v-for="category in LEAD_SCORE_CATEGORIES"
          :key="category"
          v-model.number="model.weights[category]"
          type="number"
          :label="t('admin.pipelineConfig.leadScoring.weightLabel', { part: t(`leadScoring.categories.${category}.name`) })"
          :name="`weight_${category}`"
          rules="required|integer|min_value:0|max_value:100"
          :data-cy="`lead-score-${category}-weight`"
        />
      </div>
      <p
        class="mt-2 text-xs"
        :class="weightsSum === 100 ? 'text-(--color-gray)' : 'text-(--color-error)'"
        data-cy="lead-score-weights-sum"
        aria-live="polite"
      >
        {{ weightsSum === 100 ? t('admin.pipelineConfig.leadScoring.sumOk') : t('admin.pipelineConfig.leadScoring.sumWrong', { sum: weightsSum }) }}
      </p>

      <!-- Full points -->
      <h3 class="mt-4 mb-2 text-sm font-medium">{{ t('admin.pipelineConfig.leadScoring.fullPointsHeading') }}</h3>
      <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <InputText
          v-for="category in LEAD_SCORE_CRITERIA_CATEGORIES"
          :key="category"
          v-model.number="model.full_points[category]"
          type="number"
          :label="t('admin.pipelineConfig.leadScoring.fullPointsLabel', { part: t(`leadScoring.categories.${category}.name`) })"
          :name="`full_${category}`"
          rules="required|integer|min_value:1|max_value:10000"
          :data-cy="`lead-score-${category}-full`"
        />
      </div>
      <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.leadScoring.fullPointsHelp') }}</p>

      <div class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <!-- Recency tiers -->
        <div>
          <h3 class="mb-2 text-sm font-medium">{{ t('admin.pipelineConfig.leadScoring.tiersHeading') }}</h3>
          <div class="flex flex-col gap-2" data-cy="lead-score-tiers">
            <div v-for="(tier, index) in model.recency_tiers" :key="index" class="flex items-end gap-2">
              <InputText
                v-model.number="tier.within_days"
                type="number"
                :label="index === 0 ? t('admin.pipelineConfig.leadScoring.tierDays') : undefined"
                :name="`tier_days_${index}`"
                rules="required|integer|min_value:1|max_value:3650"
                class="flex-1"
              />
              <InputText
                v-model.number="tier.score"
                type="number"
                :label="index === 0 ? t('admin.pipelineConfig.leadScoring.tierScore') : undefined"
                :name="`tier_score_${index}`"
                rules="required|integer|min_value:0|max_value:100"
                class="flex-1"
              />
              <UButton
                icon="material-symbols:delete-outline"
                variant="ghost"
                color="neutral"
                :disabled="model.recency_tiers.length <= 1"
                :aria-label="t('admin.pipelineConfig.leadScoring.removeTier')"
                @click="removeTier(index)"
              />
            </div>
          </div>
          <UButton
            v-if="model.recency_tiers.length < 8"
            class="mt-2"
            size="sm"
            variant="ghost"
            icon="material-symbols:add"
            :label="t('admin.pipelineConfig.leadScoring.addTier')"
            @click="addTier"
          />
          <p class="mt-1 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.leadScoring.tiersHelp') }}</p>
        </div>

        <!-- Decay -->
        <div>
          <h3 class="mb-2 text-sm font-medium">{{ t('admin.pipelineConfig.leadScoring.decayHeading') }}</h3>
          <div class="flex gap-2">
            <InputText
              v-model.number="model.decay_percent"
              type="number"
              :label="t('admin.pipelineConfig.leadScoring.decayPercent')"
              name="decay_percent"
              rules="required|integer|min_value:0|max_value:100"
              class="flex-1"
            />
            <InputText
              v-model.number="model.decay_period_days"
              type="number"
              :label="t('admin.pipelineConfig.leadScoring.decayPeriod')"
              name="decay_period_days"
              rules="required|integer|min_value:1|max_value:365"
              class="flex-1"
            />
          </div>
          <p class="mt-1 text-xs text-(--color-gray)">
            {{ t('admin.pipelineConfig.leadScoring.decayHelp', { percent: model.decay_percent || 0, days: model.decay_period_days || 0 }) }}
          </p>
        </div>
      </div>

      <!-- Bands -->
      <h3 class="mt-4 mb-2 text-sm font-medium">{{ t('admin.pipelineConfig.leadScoring.bandsHeading') }}</h3>
      <div class="flex flex-col gap-3 lg:flex-row lg:items-start">
        <InputSelect
          v-model="model.band_style"
          :label="t('admin.pipelineConfig.leadScoring.bandStyle')"
          name="band_style"
          :options="bandStyleOptions"
          rules="required"
          class="lg:w-56"
          data-cy="lead-score-band-style"
        />
        <div class="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          <template v-if="model.band_style === 'grades'">
            <InputText
              v-for="grade in (['c', 'b', 'a'] as const)"
              :key="grade"
              v-model.number="model.grade_thresholds[grade]"
              type="number"
              :label="t('admin.pipelineConfig.leadScoring.bandFrom', { band: t(`leadScoring.bands.${grade}.name`) })"
              :name="`grade_${grade}`"
              rules="required|integer|min_value:1|max_value:100"
            />
          </template>
          <template v-else>
            <InputText
              v-for="stage in (['warm', 'mql', 'sql', 'hot'] as const)"
              :key="stage"
              v-model.number="model.stage_thresholds[stage]"
              type="number"
              :label="t('admin.pipelineConfig.leadScoring.bandFrom', { band: t(`leadScoring.bands.${stage}.name`) })"
              :name="`stage_${stage}`"
              rules="required|integer|min_value:1|max_value:100"
            />
          </template>
        </div>
      </div>
      <div class="mt-2 flex flex-wrap gap-2" data-cy="lead-score-band-preview">
        <UBadge v-for="range in bandRanges" :key="range.key" :color="range.color" variant="subtle">
          {{ t(`leadScoring.bands.${range.key}.name`) }} {{ range.min }}–{{ range.max }} · {{ t(`leadScoring.bands.${range.key}.owner`) }}
        </UBadge>
      </div>
      <p v-if="!bandsAscending" class="mt-1 text-xs text-(--color-error)">{{ t('admin.pipelineConfig.leadScoring.bandsNotAscending') }}</p>

      <div class="mt-4 flex justify-end">
        <ButtonPrimary
          :label="t('admin.pipelineConfig.save')"
          fit-content
          :loading="modelLoading"
          :disabled="weightsSum !== 100 || !bandsAscending"
          data-cy="lead-score-model-save"
          @click="onSaveModel"
        />
      </div>
    </Form>
  </UCard>

  <UCard :ui="GLASS_PANEL_UI">
    <template #header>
      <div class="flex items-center justify-between">
        <CardTitle>{{ t('admin.pipelineConfig.leadScoring.heading') }}</CardTitle>
        <ButtonPrimary
          :label="t('admin.pipelineConfig.leadScoring.addCriterion')"
          icon="material-symbols:add"
          small
          fit-content
          @click="openAddCriterion"
        />
      </div>
    </template>

    <p class="mb-3 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.leadScoring.help') }}</p>

    <TableData
      :columns="criterionColumns"
      :rows="criterionRows"
      :total="criterionRows.length"
      :total-page="1"
      :per-page="criterionRows.length || 1"
      :page="1"
      :loading="loading"
      @edit="onEditCriterion"
      @delete="requestDeactivateCriterion"
    />
  </UCard>

  <CrmLeadScoringCriterionModal
    v-model:open="criterionModalOpen"
    :criterion="editingCriterion"
    @submit="onSubmitCriterion"
  />
  <CrmConfirmDeleteModal
    v-model:open="deactivateCriterionOpen"
    :title="t('admin.pipelineConfig.deactivate')"
    :body="t('admin.pipelineConfig.leadScoring.deactivateConfirm')"
    :confirm-label="t('admin.pipelineConfig.deactivate')"
    confirm-color="warning"
    @confirm="confirmDeactivateCriterion"
  />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import TABLE_CARD_TYPE from '~/constants/tableCardType'
import { GLASS_PANEL_UI } from '~/constants/ui'

defineProps<{
  loading: boolean
}>()

const { t } = useI18n()
const { success, error } = useNotify()
const { activeBadge } = useActiveStatusBadge()
const showFormErrors = useApiFormErrors()
const { notifyApiError } = useApiErrorNotifier()
const leadScoringCriteriaStore = useLeadScoringCriteriaStore()
const { criterionRuleLabel } = useLeadScoringLabels()

// ── Score model ───────────────────────────────────────────────────

const PRESET_KEYS = ['b2b', 'sme'] as const

const clone = (m: LeadScoringModel | LeadScoringModelUpdatePayload): LeadScoringModelUpdatePayload => ({
  weights: { ...m.weights },
  full_points: { ...m.full_points },
  recency_tiers: m.recency_tiers.map(tier => ({ ...tier })),
  decay_percent: m.decay_percent,
  decay_period_days: m.decay_period_days,
  band_style: m.band_style,
  stage_thresholds: { ...m.stage_thresholds },
  grade_thresholds: { ...m.grade_thresholds },
})

const model = reactive<LeadScoringModelUpdatePayload>(clone(DEFAULT_LEAD_SCORING_MODEL))
const modelFormRef = ref<{ validate: () => Promise<{ valid: boolean }>, setErrors: (errors: Record<string, string>) => void, getValues: () => Record<string, unknown> } | null>(null)
const { loading: modelLoading, guard: guardModel } = useSubmitGuard()

watch(() => leadScoringCriteriaStore.model, (value) => {
  if (value) Object.assign(model, clone(value))
}, { immediate: true })

onMounted(() => {
  leadScoringCriteriaStore.fetchModel().catch(notifyApiError)
})

const weightsSum = computed(() => LEAD_SCORE_CATEGORIES.reduce((sum, c) => sum + (Number(model.weights[c]) || 0), 0))

const bandsAscending = computed(() => {
  const bounds = model.band_style === 'grades'
    ? [model.grade_thresholds.c, model.grade_thresholds.b, model.grade_thresholds.a]
    : [model.stage_thresholds.warm, model.stage_thresholds.mql, model.stage_thresholds.sql, model.stage_thresholds.hot]
  return bounds.every((b, i) => Number(b) > 0 && Number(b) <= 100 && (i === 0 || Number(b) > Number(bounds[i - 1])))
})
const bandRanges = computed(() => leadScoreBandRanges(model))

const bandStyleOptions = computed<Select[]>(() => [
  { label: t('admin.pipelineConfig.leadScoring.bandStyles.stages'), value: 'stages' },
  { label: t('admin.pipelineConfig.leadScoring.bandStyles.grades'), value: 'grades' },
])

const applyPreset = (key: typeof PRESET_KEYS[number]) => {
  const preset = LEAD_SCORING_PRESETS[key]
  model.weights = { ...preset.weights }
  model.full_points = { ...preset.full_points }
  model.decay_percent = preset.decay_percent
  model.decay_period_days = preset.decay_period_days
  model.band_style = preset.band_style
}

const removeTier = (index: number) => { model.recency_tiers.splice(index, 1) }
const addTier = () => {
  const last = model.recency_tiers.at(-1)
  model.recency_tiers.push({ within_days: (last?.within_days ?? 0) + 30, score: 0 })
}

// API field paths → this form's input names, so a 422 lands on the input.
const FIELD_MAP: Record<string, string> = {
  'weights.fit': 'weight_fit',
  'weights.behavior': 'weight_behavior',
  'weights.intent': 'weight_intent',
  'weights.recency': 'weight_recency',
  'full_points.fit': 'full_fit',
  'full_points.behavior': 'full_behavior',
  'full_points.intent': 'full_intent',
}

const onSubmitModel = guardModel(async () => {
  const payload: LeadScoringModelUpdatePayload = {
    ...clone(model),
    recency_tiers: [...model.recency_tiers].sort((a, b) => a.within_days - b.within_days),
  }
  try {
    await leadScoringCriteriaStore.updateModel(payload)
    success(t('admin.pipelineConfig.leadScoring.modelSaveSuccess'))
  } catch (err) {
    if (modelFormRef.value) showFormErrors(err, modelFormRef.value.setErrors, modelFormRef.value.getValues(), { fieldMap: FIELD_MAP })
    else error(getApiErrorMessage(err, t('global.genericError')))
  }
})
const onSaveModel = async () => {
  const result = await modelFormRef.value?.validate()
  if (result?.valid) onSubmitModel()
}

// ── Criteria ──────────────────────────────────────────────────────

const criterionModalOpen = ref(false)
const editingCriterion = ref<LeadScoringCriterion | null>(null)

const openAddCriterion = () => {
  editingCriterion.value = null
  criterionModalOpen.value = true
}
const onEditCriterion = (row: LeadScoringCriterion) => {
  editingCriterion.value = leadScoringCriteriaStore.items.find(c => c.id === row.id) || null
  criterionModalOpen.value = true
}

// Criteria changes rescore every Lead server-side; the model's active
// criteria list (shown on the guide) is refreshed alongside.
const refreshModel = () => leadScoringCriteriaStore.fetchModel().catch(() => {})

const onSubmitCriterion = async (payload: LeadScoringCriterionUpdatePayload & { is_active: boolean }) => {
  try {
    if (editingCriterion.value) {
      await leadScoringCriteriaStore.update(editingCriterion.value.id, payload)
    } else {
      await leadScoringCriteriaStore.add(payload)
    }
    success(t('admin.pipelineConfig.leadScoring.saveSuccess'))
    refreshModel()
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
    return submitFailure(err)
  }
}

const { open: deactivateCriterionOpen, target: criterionTarget, requestDelete: requestDeactivateCriterion, closeDelete: closeDeactivateCriterion } = useDeleteConfirm<LeadScoringCriterion>()
const confirmDeactivateCriterion = async () => {
  if (criterionTarget.value) {
    try {
      await leadScoringCriteriaStore.remove(criterionTarget.value.id)
      success(t('admin.pipelineConfig.leadScoring.deactivateSuccess'))
      refreshModel()
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDeactivateCriterion()
}

const criterionRows = computed(() => [...leadScoringCriteriaStore.items]
  .sort((a, b) => LEAD_SCORE_CATEGORIES.indexOf(leadScoringCategoryOf(a)) - LEAD_SCORE_CATEGORIES.indexOf(leadScoringCategoryOf(b)) || a.id - b.id)
  .map(criterion => ({
    ...criterion,
    categoryLabel: t(`leadScoring.categories.${leadScoringCategoryOf(criterion)}.name`),
    ruleLabel: criterionRuleLabel(criterion),
    pointsLabel: t('leadScoring.signedPoints', { points: criterion.weight > 0 ? `+${criterion.weight}` : String(criterion.weight) }),
    trackLabel: criterion.track ? t(`leadScoring.tracks.${criterion.track}`) : '-',
    statusBadge: activeBadge(criterion.is_active, t('admin.pipelineConfig.statusActive'), t('admin.pipelineConfig.statusInactive')),
  })))

const criterionColumns = computed<TableDataColumn[]>(() => [
  { label: t('admin.pipelineConfig.leadScoring.columns.name'), align: 'left', field: 'name' },
  { label: t('admin.pipelineConfig.leadScoring.columns.category'), align: 'left', field: 'categoryLabel' },
  { label: t('admin.pipelineConfig.leadScoring.columns.rule'), align: 'left', field: 'ruleLabel' },
  { label: t('admin.pipelineConfig.leadScoring.columns.weight'), align: 'left', field: 'pointsLabel', fit: true },
  { label: t('admin.pipelineConfig.leadScoring.columns.track'), align: 'left', field: 'trackLabel' },
  { label: t('admin.pipelineConfig.leadScoring.columns.status'), align: 'left', field: 'statusBadge', type: TABLE_CARD_TYPE.STATUS },
  {
    label: t('admin.pipelineConfig.leadScoring.columns.action'),
    align: 'left',
    field: 'action',
    type: TABLE_CARD_TYPE.ACTION,
    actions: [
      { label: t('admin.pipelineConfig.edit'), emitName: 'edit', isBorderBottom: true },
      { label: t('admin.pipelineConfig.deactivate'), emitName: 'delete', isBorderBottom: false },
    ],
  },
])
</script>
