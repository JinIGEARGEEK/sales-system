<template>
  <div class="mb-8" data-cy="dashboard-prospects">
    <DashboardSectionHeader
      :title="t('crm.dashboard.sectionProspectFunnel')"
      link-to="/crm/reports/prospect-source"
      :link-text="t('crm.dashboard.viewFullReport')"
      :scope="scope"
    />

    <!-- None at all: one line, not three zero cards and two empty charts. -->
    <div
      v-if="isEmpty"
      class="flex items-center gap-1.5 rounded-lg border border-(--color-light-gray-2) bg-white px-4 py-2.5 text-sm text-(--color-gray)"
      data-cy="dashboard-prospects-empty"
    >
      <UIcon name="material-symbols:contact-mail-outline" class="size-4" aria-hidden="true" />
      {{ t('crm.dashboard.noProspectData') }}
    </div>

    <template v-else>
      <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <CrmStatCard
          :label="t('crm.dashboard.totalProspects')"
          icon="material-symbols:contact-mail-outline"
          icon-class="text-(--color-info-toast)"
          icon-bg-class="bg-(--color-info-toast)/25"
          accent-glass-class="bg-gradient-to-r from-(--color-info-toast)/20 to-transparent"
          to="/crm/prospects"
        >
          {{ summary?.total_prospects ?? 0 }}
        </CrmStatCard>
        <CrmStatCard
          :label="t('crm.dashboard.openProspects')"
          icon="material-symbols:person-search-outline"
          icon-class="text-(--color-warning-hover)"
          icon-bg-class="bg-(--color-warning-hover)/25"
          accent-glass-class="bg-gradient-to-r from-(--color-warning-hover)/20 to-transparent"
          to="/crm/prospects"
        >
          {{ summary?.open_prospects ?? 0 }}
        </CrmStatCard>
        <CrmStatCard
          :label="t('crm.dashboard.prospectConversionRate')"
          :tooltip="t('crm.dashboard.prospectConversionRateTooltip')"
          icon="material-symbols:trending-up"
          icon-class="text-(--color-success-toast)"
          icon-bg-class="bg-(--color-success-toast)/25"
          accent-glass-class="bg-gradient-to-r from-(--color-success-toast)/20 to-transparent"
          to="/crm/reports/prospect-source"
        >
          {{ (summary?.conversion_rate ?? 0).toFixed(1) }}%
        </CrmStatCard>
      </div>

      <div class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <UCard>
          <template #header>
            <CardTitle size="lg">{{ t('crm.dashboard.prospectsByStatus') }}</CardTitle>
          </template>
          <div v-if="!statusRows.length" class="py-6 text-center text-sm text-(--color-gray)">
            {{ t('crm.dashboard.noProspectData') }}
          </div>
          <div v-else class="flex flex-col gap-3">
            <CrmMetricBar
              v-for="(row, index) in statusRows"
              :key="row.status"
              :label="row.status"
              :percent="row.percent"
              :bar-class="(CHART_CATEGORICAL_COLORS[index] ?? CHART_FALLBACK_COLOR).bar"
              :to="`/crm/prospects?status=${encodeURIComponent(row.status)}`"
            >
              <span class="min-w-10 shrink-0 whitespace-nowrap text-right text-sm text-(--color-gray)">{{ row.count }}</span>
            </CrmMetricBar>
          </div>
        </UCard>

        <UCard>
          <template #header>
            <CardTitle size="lg">{{ t('crm.dashboard.prospectsBySource') }}</CardTitle>
          </template>
          <div v-if="!(summary?.source_breakdown?.length)" class="py-6 text-center text-sm text-(--color-gray)">
            {{ t('crm.dashboard.noProspectData') }}
          </div>
          <div v-else class="flex flex-col gap-3">
            <CrmMetricBar
              v-for="row in summary!.source_breakdown"
              :key="row.source"
              :label="row.source"
              :percent="Math.round(row.conversion_rate)"
              :to="`/crm/prospects?source=${encodeURIComponent(row.source)}`"
            >
              <span class="min-w-24 shrink-0 whitespace-nowrap text-right text-sm text-(--color-gray)">{{ row.converted }} / {{ row.total }}</span>
              <span class="min-w-14 shrink-0 whitespace-nowrap text-right text-xs text-(--color-gray)">{{ row.conversion_rate.toFixed(1) }}%</span>
            </CrmMetricBar>
          </div>
        </UCard>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CHART_CATEGORICAL_COLORS, CHART_FALLBACK_COLOR } from '~/constants/ui'

const { t } = useI18n()

const props = defineProps<{
  summary: ProspectDashboardSummary | null
  loading?: boolean
  // "Ignores filters", on a page that has a filter bar.
  scope?: string
}>()

// Skeletons while loading, not a real-looking 0.
provideStatCardLoading(computed(() => !!props.loading && !props.summary))
const isEmpty = computed(() => props.summary !== null && (props.summary.total_prospects ?? 0) === 0)

// Bars scale against the largest status bucket, same convention as the
// Sales dashboard's own stage-breakdown bars (DashboardPipelineOpportunities).
const statusRows = computed(() => {
  const rows = props.summary?.status_breakdown ?? []
  const maxCount = Math.max(...rows.map(r => r.count), 1)
  return rows.map(row => ({ ...row, percent: Math.round((row.count / maxCount) * 100) }))
})
</script>
