<template>
  <div class="p-5">
    <PageHeader :title="t('leadScoring.guide.title')" :subtitle="t('leadScoring.guide.subtitle')" @back="goBack()">
      <template #actions>
        <ButtonPrimary
          v-if="isAdmin"
          outline
          icon="material-symbols:tune"
          :label="t('leadScoring.guide.configure')"
          data-cy="lead-scoring-configure"
          @click="navigateTo('/admin/pipeline-config?tab=leads')"
        />
      </template>
    </PageHeader>

    <p v-if="usingDefaults" class="mb-4 flex items-center gap-1.5 text-xs text-(--color-gray)">
      <UIcon name="material-symbols:info-outline" class="size-3.5 shrink-0" aria-hidden="true" />
      {{ t('leadScoring.guide.defaultsNote') }}
    </p>

    <!-- On this page -->
    <nav class="mb-4 flex flex-wrap gap-2" :aria-label="t('leadScoring.guide.onThisPage')">
      <UButton
        v-for="section in SECTIONS"
        :key="section"
        :to="`#${section}`"
        size="xs"
        variant="soft"
        color="neutral"
        :label="t(`leadScoring.guide.nav.${section}`)"
      />
    </nav>

    <!-- 1. Formula -->
    <UCard id="formula" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.formulaHeading') }}</CardTitle>
      </template>
      <p class="mb-3 text-sm">{{ t('leadScoring.guide.formulaIntro') }}</p>
      <div class="mb-2 overflow-x-auto rounded-lg bg-(--color-light-gray-1) px-4 py-3 text-center text-sm font-medium" data-cy="lead-scoring-formula">
        {{ t('leadScoring.guide.formula', { fit: model.weights.fit, behavior: model.weights.behavior, intent: model.weights.intent, recency: model.weights.recency }) }}
      </div>
      <p class="mb-4 text-center text-xs text-(--color-gray)">{{ t('leadScoring.guide.formulaNormalized') }}</p>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div
          v-for="category in LEAD_SCORE_CATEGORIES"
          :key="category"
          class="flex flex-col gap-2 rounded-lg border border-(--color-light-gray-2) bg-white/70 p-3"
          :data-cy="`lead-scoring-part-${category}`"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="flex items-center gap-1.5 font-medium">
              <UIcon :name="LEAD_SCORE_CATEGORY_ICON[category]" class="size-5 shrink-0 text-(--color-primary)" aria-hidden="true" />
              {{ t(`leadScoring.categories.${category}.name`) }}
            </span>
            <UBadge :color="LEAD_SCORE_CATEGORY_COLOR[category]" variant="subtle" size="sm">
              {{ t('leadScoring.guide.weightOfScore', { weight: model.weights[category] }) }}
            </UBadge>
          </div>
          <p class="text-xs text-(--color-gray)">{{ t(`leadScoring.categories.${category}.question`) }}</p>
          <p class="text-sm">{{ t(`leadScoring.categories.${category}.description`) }}</p>
          <p class="text-xs text-(--color-gray)">
            {{ category === 'recency' ? t('leadScoring.guide.recencyFull') : t('leadScoring.guide.fullPoints', { full: model.full_points[category as LeadScoreCriteriaCategory] }) }}
          </p>
        </div>
      </div>
    </UCard>

    <!-- 2. Each part -->
    <UCard id="parts" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI" data-cy="lead-scoring-criteria">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.partsHeading') }}</CardTitle>
      </template>
      <ol class="mb-4 flex list-decimal flex-col gap-1 pl-5 text-sm">
        <li>{{ t('leadScoring.guide.partsStep1') }}</li>
        <li>{{ t('leadScoring.guide.partsStep2') }}</li>
        <li>{{ t('leadScoring.guide.partsStep3') }}</li>
      </ol>
      <div class="mb-4 rounded-lg bg-(--color-light-gray-1) px-3 py-2 text-xs">{{ t('leadScoring.guide.partFormula') }}</div>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div v-for="category in LEAD_SCORE_CRITERIA_CATEGORIES" :key="category" class="rounded-lg border border-(--color-light-gray-2) p-3">
          <p class="mb-2 flex items-center justify-between gap-2 text-sm font-medium">
            <span class="flex items-center gap-1.5">
              <UIcon :name="LEAD_SCORE_CATEGORY_ICON[category]" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
              {{ t(`leadScoring.categories.${category}.name`) }}
            </span>
            <span class="text-xs font-normal text-(--color-gray)">{{ t('leadScoring.guide.fullPoints', { full: model.full_points[category] }) }}</span>
          </p>
          <table v-if="criteriaBy[category].length" class="w-full text-sm">
            <thead>
              <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
                <th class="py-1 font-medium">{{ t('leadScoring.guide.colCriterion') }}</th>
                <th class="py-1 text-right font-medium">{{ t('leadScoring.guide.colPoints') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="criterion in criteriaBy[category]" :key="criterion.id" class="border-b border-(--color-light-gray-2) last:border-0">
                <td class="py-1">
                  {{ criterion.name }}
                  <span class="block text-xs text-(--color-gray)">{{ criterionRuleLabel(criterion) }}</span>
                </td>
                <td class="py-1 text-right whitespace-nowrap" :class="criterion.weight < 0 ? 'text-(--color-error)' : ''">
                  {{ criterion.weight > 0 ? '+' : '' }}{{ criterion.weight }}
                </td>
              </tr>
            </tbody>
          </table>
          <p v-else class="text-xs text-(--color-gray)">{{ t('leadScoring.guide.noCriteriaInPart') }}</p>
        </div>

        <div class="rounded-lg border border-(--color-light-gray-2) p-3">
          <p class="mb-2 flex items-center gap-1.5 text-sm font-medium">
            <UIcon :name="LEAD_SCORE_CATEGORY_ICON.recency" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
            {{ t('leadScoring.categories.recency.name') }}
          </p>
          <table class="w-full text-sm" data-cy="lead-scoring-recency-table">
            <thead>
              <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
                <th class="py-1 font-medium">{{ t('leadScoring.guide.lastActivity') }}</th>
                <th class="py-1 text-right font-medium">{{ t('leadScoring.guide.recencyScore') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="tier in sortedTiers" :key="tier.within_days" class="border-b border-(--color-light-gray-2)">
                <td class="py-1">{{ tier.within_days === 1 ? t('leadScoring.guide.within24h') : t('leadScoring.guide.withinDays', { days: tier.within_days }) }}</td>
                <td class="py-1 text-right">{{ tier.score }}</td>
              </tr>
              <tr>
                <td class="py-1">{{ t('leadScoring.guide.moreThanDays', { days: sortedTiers.at(-1)?.within_days ?? 0 }) }}</td>
                <td class="py-1 text-right">0</td>
              </tr>
            </tbody>
          </table>
          <p class="mt-2 text-xs text-(--color-gray)">{{ t('leadScoring.guide.recencyEngagement') }}</p>
        </div>
      </div>
    </UCard>

    <!-- 3. Decay -->
    <UCard id="decay" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.decayHeading') }}</CardTitle>
      </template>
      <p class="mb-3 text-sm">{{ t('leadScoring.guide.decayIntro', { percent: model.decay_percent, days: model.decay_period_days }) }}</p>
      <div class="mb-3 rounded-lg bg-(--color-light-gray-1) px-3 py-2 text-xs">{{ t('leadScoring.guide.decayFormula') }}</div>
      <table class="w-full max-w-md text-sm" data-cy="lead-scoring-decay-table">
        <thead>
          <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
            <th class="py-1 font-medium">{{ t('leadScoring.guide.decayAge') }}</th>
            <th class="py-1 text-right font-medium">{{ t('leadScoring.guide.decayWorth', { points: 20 }) }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in decayRows" :key="row.days" class="border-b border-(--color-light-gray-2) last:border-0">
            <td class="py-1">{{ t('leadScoring.guide.daysValue', { days: row.days }) }}</td>
            <td class="py-1 text-right">{{ row.points }}</td>
          </tr>
        </tbody>
      </table>
      <p class="mt-2 text-xs text-(--color-gray)">{{ t('leadScoring.guide.decayWhich') }}</p>
    </UCard>

    <!-- 4. Worked example -->
    <UCard id="example" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI" data-cy="lead-scoring-calculator">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <CardTitle>{{ t('leadScoring.guide.exampleHeading') }}</CardTitle>
          <UButton size="sm" variant="outline" color="neutral" :label="t('leadScoring.guide.loadCtoExample')" data-cy="lead-scoring-load-example" @click="loadCtoExample" />
        </div>
      </template>
      <p class="mb-3 text-sm">{{ t('leadScoring.guide.exampleIntro') }}</p>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <InputText v-model.number="example.fit" type="number" name="example_fit" :label="t('leadScoring.guide.rawPoints', { part: t('leadScoring.categories.fit.name') })" />
        <InputText v-model.number="example.behavior" type="number" name="example_behavior" :label="t('leadScoring.guide.rawPoints', { part: t('leadScoring.categories.behavior.name') })" />
        <InputText v-model.number="example.intent" type="number" name="example_intent" :label="t('leadScoring.guide.rawPoints', { part: t('leadScoring.categories.intent.name') })" />
        <InputText v-model.number="example.days" type="number" name="example_days" :label="t('leadScoring.guide.daysSince')" />
      </div>

      <div class="mt-4 overflow-x-auto">
        <table class="w-full min-w-[32rem] text-sm">
          <thead>
            <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colPart') }}</th>
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colPartScore') }}</th>
              <th class="py-1 text-right font-medium">{{ t('leadScoring.guide.colWeight') }}</th>
              <th class="py-1 text-right font-medium">{{ t('leadScoring.guide.colWeighted') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in exampleRows" :key="row.category" class="border-b border-(--color-light-gray-2)">
              <td class="py-1.5">
                <span class="flex items-center gap-1.5">
                  <UIcon :name="LEAD_SCORE_CATEGORY_ICON[row.category]" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
                  {{ t(`leadScoring.categories.${row.category}.name`) }}
                </span>
              </td>
              <td class="py-1.5">
                <span class="font-medium">{{ row.score }}</span>
                <span class="block text-xs text-(--color-gray)">{{ row.how }}</span>
              </td>
              <td class="py-1.5 text-right">× {{ row.weight }}%</td>
              <td class="py-1.5 text-right font-medium">{{ fmt(row.weighted) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span class="text-sm font-medium" data-cy="lead-scoring-example-total">
          {{ t('leadScoring.guide.exampleTotal', { exact: fmt(exampleExact), total: exampleTotal }) }}
        </span>
        <UBadge :color="leadScoreBandColor(exampleBand)" variant="subtle" data-cy="lead-scoring-example-band">
          {{ t(`leadScoring.bands.${exampleBand}.name`) }} · {{ t(`leadScoring.bands.${exampleBand}.owner`) }}
        </UBadge>
      </div>
    </UCard>

    <!-- 5. Bands and owners -->
    <UCard id="bands" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI" data-cy="lead-scoring-bands">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.bandsHeading') }}</CardTitle>
      </template>
      <p class="mb-3 text-sm">{{ t(model.band_style === 'grades' ? 'leadScoring.guide.bandsIntroGrades' : 'leadScoring.guide.bandsIntroStages') }}</p>
      <div class="overflow-x-auto">
        <table class="w-full min-w-[32rem] text-sm">
          <thead>
            <tr class="border-b border-(--color-light-gray-2) text-left text-xs text-(--color-gray)">
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colScore') }}</th>
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colBand') }}</th>
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colOwner') }}</th>
              <th class="py-1 font-medium">{{ t('leadScoring.guide.colAction') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="range in [...bandRanges].reverse()" :key="range.key" class="border-b border-(--color-light-gray-2) last:border-0">
              <td class="py-1.5 whitespace-nowrap">{{ range.min }}–{{ range.max }}</td>
              <td class="py-1.5"><UBadge :color="range.color" variant="subtle" size="sm">{{ t(`leadScoring.bands.${range.key}.name`) }}</UBadge></td>
              <td class="py-1.5">{{ t(`leadScoring.bands.${range.key}.owner`) }}</td>
              <td class="py-1.5 text-(--color-gray)">{{ t(`leadScoring.bands.${range.key}.action`) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="mt-3 text-xs text-(--color-gray)">{{ t('leadScoring.guide.bandsSalesReady') }}</p>
      <p class="mt-1 text-xs text-(--color-gray)">{{ t('leadScoring.guide.prioritySort') }}</p>
    </UCard>

    <!-- 6. Marketing vs Sales score, and signals -->
    <UCard id="signals" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.tracksHeading') }}</CardTitle>
      </template>
      <p class="mb-3 text-sm">{{ t('leadScoring.guide.tracksIntro') }}</p>
      <div class="mb-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <div v-for="track in (['marketing', 'sales'] as const)" :key="track" class="rounded-lg bg-(--color-light-gray-1) p-3">
          <p class="mb-1 text-sm font-medium">{{ t(`leadScoring.guide.track.${track}.name`) }}</p>
          <p class="mb-2 text-xs text-(--color-gray)">{{ t(`leadScoring.guide.track.${track}.text`) }}</p>
          <div class="flex flex-wrap gap-1">
            <UBadge v-for="type in eventsByTrack[track]" :key="type" size="sm" variant="outline" :color="LEAD_EVENT_TYPES[type].negative ? 'error' : 'neutral'">
              {{ eventLabel(type) }}
            </UBadge>
          </div>
        </div>
      </div>
      <h3 class="mb-1 text-sm font-medium">{{ t('leadScoring.guide.signalsHeading') }}</h3>
      <ul class="flex list-disc flex-col gap-1 pl-5 text-sm">
        <li>{{ t('leadScoring.guide.signalsManual') }}</li>
        <li>{{ t('leadScoring.guide.signalsApi') }}</li>
        <li>{{ t('leadScoring.guide.signalsCrm') }}</li>
      </ul>
      <pre class="mt-2 overflow-x-auto rounded-lg bg-(--color-light-gray-1) p-3 text-xs">POST /api/v1/open/leads/{id}/events
X-API-Key: …
{ "type": "pricing_page_visit", "occurred_at": "2026-12-01T09:30:00+07:00" }</pre>
    </UCard>

    <!-- 7. Setup -->
    <UCard id="setup" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.setupHeading') }}</CardTitle>
      </template>
      <p class="mb-3 text-sm text-(--color-gray)">{{ t('leadScoring.guide.setupIntro') }}</p>
      <ol class="flex flex-col gap-3">
        <li v-for="index in listLength('leadScoring.guide.setupSteps')" :key="index" class="flex gap-3">
          <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-(--color-primary) text-xs text-white">{{ index }}</span>
          <div>
            <p class="text-sm font-medium">{{ t(`leadScoring.guide.setupSteps.${index - 1}.title`) }}</p>
            <p class="text-sm text-(--color-gray)">{{ t(`leadScoring.guide.setupSteps.${index - 1}.text`) }}</p>
          </div>
        </li>
      </ol>
    </UCard>

    <!-- 8. Best practices -->
    <UCard id="practices" class="mb-4 scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.practicesHeading') }}</CardTitle>
      </template>
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div v-for="index in listLength('leadScoring.guide.practices')" :key="index" class="rounded-lg border border-(--color-light-gray-2) p-3">
          <p class="text-sm font-medium">{{ t(`leadScoring.guide.practices.${index - 1}.title`) }}</p>
          <p class="text-sm text-(--color-gray)">{{ t(`leadScoring.guide.practices.${index - 1}.text`) }}</p>
        </div>
      </div>
    </UCard>

    <!-- 9. FAQ -->
    <UCard id="faq" class="scroll-mt-20" :ui="GLASS_PANEL_UI">
      <template #header>
        <CardTitle>{{ t('leadScoring.guide.faqHeading') }}</CardTitle>
      </template>
      <dl class="flex flex-col gap-3">
        <div v-for="index in listLength('leadScoring.guide.faq')" :key="index">
          <dt class="text-sm font-medium">{{ t(`leadScoring.guide.faq.${index - 1}.q`) }}</dt>
          <dd class="text-sm text-(--color-gray)">{{ t(`leadScoring.guide.faq.${index - 1}.a`) }}</dd>
        </div>
      </dl>
    </UCard>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'

const { t, tm } = useI18n()

useHead({ title: t('leadScoring.guide.title') })

// How many entries a locale list has — rendered with indexed t() keys.
const listLength = (key: string) => (tm(key) as unknown[]).length

const goBack = useBackNavigation('/crm/leads')
const { hasRole } = useRole()
const isAdmin = computed(() => hasRole('Admin'))
const { eventLabel, criterionRuleLabel } = useLeadScoringLabels()

const SECTIONS = ['formula', 'parts', 'decay', 'example', 'bands', 'signals', 'setup', 'practices', 'faq'] as const

const leadScoringCriteriaStore = useLeadScoringCriteriaStore()
// The API's defaults until the live model loads, and kept if it can't.
const model = computed(() => leadScoringCriteriaStore.model ?? DEFAULT_LEAD_SCORING_MODEL)
const usingDefaults = ref(false)

onMounted(() => {
  leadScoringCriteriaStore.fetchModel({ skipErrorRedirect: true }).catch(() => { usingDefaults.value = true })
})

const fmt = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, ''))

const criteriaBy = computed(() => {
  const groups: Record<LeadScoreCriteriaCategory, LeadScoringCriterion[]> = { fit: [], behavior: [], intent: [] }
  for (const criterion of model.value.criteria) groups[leadScoringCategoryOf(criterion)].push(criterion)
  return groups
})

const sortedTiers = computed(() => [...model.value.recency_tiers].sort((a, b) => a.within_days - b.within_days))

const decayRows = computed(() => {
  const period = model.value.decay_period_days || 30
  return [0, 1, 2, 3, 6].map(n => ({
    days: n * period,
    points: fmt(Math.round(20 * leadDecayFactor(n * period, model.value.decay_percent, period) * 10) / 10),
  }))
})

const bandRanges = computed(() => leadScoreBandRanges(model.value))

// Interactive worked example (raw part points + days since engagement).
const example = reactive({ fit: 60, behavior: 90, intent: 45, days: 0 })

// The spec's CTO example: Fit 80, Behavior 90, Intent 75, Recency 100 at the
// default full points (60/75, 90/100, 45/60) — 84.75.
const loadCtoExample = () => {
  const full = model.value.full_points
  Object.assign(example, {
    fit: Math.round(full.fit * 0.8),
    behavior: Math.round(full.behavior * 0.9),
    intent: Math.round(full.intent * 0.75),
    days: 0,
  })
}

const exampleRows = computed(() => {
  const m = model.value
  const part = (category: LeadScoreCriteriaCategory, raw: number) => {
    const points = Number(raw) || 0
    const score = leadPartScore(points, m.full_points[category])
    return {
      category: category as LeadScoreCategory,
      score,
      how: t('leadScoring.guide.howPart', { points, full: m.full_points[category] }),
      weight: m.weights[category],
      weighted: score * m.weights[category] / 100,
    }
  }
  const days = Math.max(0, Number(example.days) || 0)
  const recency = leadRecencyScore(m.recency_tiers, days)
  return [
    part('fit', example.fit),
    part('behavior', example.behavior),
    part('intent', example.intent),
    {
      category: 'recency' as LeadScoreCategory,
      score: recency,
      how: t('leadScoring.guide.howRecency', { days }),
      weight: m.weights.recency,
      weighted: recency * m.weights.recency / 100,
    },
  ]
})
const exampleExact = computed(() => Math.round(exampleRows.value.reduce((sum, row) => sum + row.weighted, 0) * 100) / 100)
const exampleTotal = computed(() => Math.min(100, Math.max(0, Math.round(exampleExact.value))))
const exampleBand = computed(() => leadScoreBandFor(model.value, exampleTotal.value))

const eventsByTrack = computed(() => ({
  marketing: LEAD_EVENT_TYPE_KEYS.filter(type => LEAD_EVENT_TYPES[type].track === 'marketing'),
  sales: LEAD_EVENT_TYPE_KEYS.filter(type => LEAD_EVENT_TYPES[type].track === 'sales'),
}))
</script>
