<template>
  <!-- "How is this calculated?" for one Lead (FR-CRM-007): each part's 0–100
  score × its weight, the criteria behind it, Recency's days since the last
  engagement, the band and who owns it, and the Marketing/Sales split.
  Fetched lazily on first open, and again after the Lead's score changes. -->
  <UPopover v-model:open="open" @update:open="onToggle">
    <!-- The trigger: an ⓘ button, or the page's own (the default slot, e.g.
         the score chip itself, so it needs no separate button beside it). -->
    <slot>
      <UButton
        icon="material-symbols:info-outline"
        variant="soft"
        color="neutral"
        size="xs"
        class="cursor-pointer rounded-full"
        :aria-label="t('crm.leads.detail.scoreBreakdownTitle')"
        data-cy="lead-score-breakdown-toggle"
      />
    </slot>
    <template #content>
      <div class="max-h-[80vh] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto p-3" data-cy="lead-score-breakdown">
        <p class="mb-2 text-sm font-medium">{{ t('crm.leads.detail.scoreBreakdownTitle') }}</p>
        <div v-if="loading" class="py-2 text-center text-sm text-(--color-gray)">{{ t('global.loading') }}</div>
        <div v-else-if="failed" class="flex flex-col items-start gap-2 py-1 text-sm text-(--color-gray)">
          <span>{{ t('crm.leads.detail.scoreBreakdownError') }}</span>
          <UButton size="xs" variant="outline" color="neutral" :label="t('crm.leads.detail.scoreBreakdownRetry')" @click="load" />
        </div>
        <template v-else-if="breakdown">
          <div class="flex flex-col gap-3">
            <div v-for="part in breakdown.parts" :key="part.category" :data-cy="`lead-score-part-${part.category}`">
              <div class="flex items-center justify-between gap-2 text-sm">
                <span class="flex items-center gap-1.5">
                  <UIcon :name="LEAD_SCORE_CATEGORY_ICON[part.category]" class="size-4 shrink-0 text-(--color-gray)" aria-hidden="true" />
                  {{ t(`leadScoring.categories.${part.category}.name`) }}
                </span>
                <span class="shrink-0 font-medium">
                  {{ t('crm.leads.detail.partLine', { score: part.score, weight: part.weight, weighted: formatNumber(part.weighted) }) }}
                </span>
              </div>
              <UProgress :model-value="part.score" :max="100" size="xs" :color="LEAD_SCORE_CATEGORY_COLOR[part.category]" class="mt-1" />
              <ul v-if="part.items.length" class="mt-1 flex flex-col gap-0.5">
                <li v-for="item in part.items" :key="item.id" class="flex items-center justify-between gap-3 text-xs text-(--color-gray)">
                  <span class="truncate">{{ item.count > 1 ? t('leadScoring.itemTimes', { name: item.name, count: item.count }) : item.name }}</span>
                  <span class="shrink-0" :class="item.points < 0 ? 'text-(--color-error)' : ''">{{ signed(item.points) }}</span>
                </li>
              </ul>
              <p v-if="part.category === 'recency'" class="mt-1 text-xs text-(--color-gray)">
                {{ t('crm.leads.detail.scoreRecencyDetail', { days: breakdown.days_since_engaged }) }}
              </p>
              <p v-else-if="part.items.length" class="mt-1 text-xs text-(--color-gray)">
                {{ t('crm.leads.detail.scorePointsOfFull', { points: formatNumber(part.points), full: part.full_points }) }}
              </p>
              <p v-else class="mt-1 text-xs text-(--color-gray)">{{ t('crm.leads.detail.scorePartEmpty') }}</p>
            </div>
          </div>

          <div class="mt-3 flex items-center justify-between border-t border-(--color-light-gray-2) pt-2 text-sm font-medium">
            <span>{{ t('crm.leads.detail.scoreBreakdownTotal') }}</span>
            <span data-cy="lead-score-total">{{ t('crm.leads.detail.scoreTotalLine', { exact: formatNumber(breakdown.score_exact), score: breakdown.score }) }}</span>
          </div>
          <div class="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-(--color-gray)">
            <CrmLeadScoreChip :lead="{ score: breakdown.score, score_band: breakdown.band, classification: 'none' }" hide-score />
            {{ t('crm.leads.detail.scoreOwner', { owner: t(`leadScoring.bands.${breakdown.band}.owner`) }) }}
          </div>
          <div class="mt-2 grid grid-cols-2 gap-2 text-xs">
            <div class="rounded bg-(--color-light-gray-1) px-2 py-1">
              {{ t('leadScoring.marketingScore') }} <span class="font-medium">{{ breakdown.marketing_score }}</span>
            </div>
            <div class="rounded bg-(--color-light-gray-1) px-2 py-1">
              {{ t('leadScoring.salesScore') }} <span class="font-medium">{{ breakdown.sales_score }}</span>
            </div>
          </div>
          <p v-if="breakdown.sales_ready" class="mt-2 text-xs text-(--color-gray)">{{ t('crm.leads.detail.scoreBreakdownManualSql') }}</p>
          <NuxtLink to="/crm/lead-scoring" class="mt-2 inline-flex items-center gap-1 text-xs text-(--color-primary) underline-offset-2 hover:underline" data-cy="lead-score-guide-link">
            <UIcon name="material-symbols:menu-book-outline" class="size-3.5" aria-hidden="true" />
            {{ t('crm.leads.detail.scoreGuideLink') }}
          </NuxtLink>
        </template>
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  lead: Pick<Lead, 'id' | 'score' | 'score_band' | 'last_engaged_at' | 'sales_ready'>
}>()

const { t } = useI18n()
const leadsStore = useLeadsStore()

const open = ref(false)
const breakdown = ref<LeadScoreBreakdown | null>(null)
const loading = ref(false)
const failed = ref(false)

const formatNumber = (value: number) => (Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0$/, ''))
const signed = (value: number) => (value > 0 ? `+${formatNumber(value)}` : formatNumber(value))

const load = () => {
  failed.value = false
  loading.value = true
  leadsStore.fetchScoreBreakdown(props.lead.id)
    .then((result) => { breakdown.value = result })
    .catch(() => { failed.value = true })
    .finally(() => { loading.value = false })
}

const onToggle = (isOpen: boolean) => {
  if (!isOpen || breakdown.value || loading.value) return
  load()
}

// A different Lead, or this one rescored (activity/event logged, edit, Sales
// Ready toggled): drop the cached breakdown so the next open refetches it.
watch(() => [props.lead.id, props.lead.score, props.lead.score_band, props.lead.last_engaged_at, props.lead.sales_ready], () => {
  breakdown.value = null
  failed.value = false
  if (open.value) load()
})
</script>
