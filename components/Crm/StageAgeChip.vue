<template>
  <!-- "Nd in stage", or "Stale · Nd in stage" in the warning colour once a
  card has sat in its stage past that stage's threshold (CRM Settings, else
  14 days). The tooltip gives the record's own date. Shared by the Overview
  Pipeline cards and the Deals / Potential Customers Kanban cards, so a card
  reads the same on every board. Only for open stages: the caller leaves it
  off closed lanes. -->
  <UTooltip :text="tooltip" :ui="MULTILINE_TOOLTIP_UI">
    <UBadge
      :size="size"
      variant="subtle"
      :color="stale ? 'warning' : 'neutral'"
      :icon="stale ? 'material-symbols:schedule-outline' : undefined"
      :label="stale ? `${t('crm.overviewPipeline.highlight.stale')} · ${t('crm.overviewPipeline.card.daysInStage', { days })}` : t('crm.overviewPipeline.card.daysInStage', { days })"
      :data-cy="stale ? 'stage-age-chip-stale' : 'stage-age-chip'"
    />
  </UTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MULTILINE_TOOLTIP_UI } from '~/constants/ui'
import { OVERVIEW_STALE_DAYS, daysInStage, isStaleCard } from '~/composables/utils/usePipelineOverview'

const props = withDefaults(defineProps<{
  // The stage's name, quoted in the tooltip.
  stage: string
  // When the record entered its stage (stage_entered_at); rows that predate
  // it fall back to created_at, as daysInStage does.
  enteredAt?: string | Date | null
  createdAt: string | Date
  // The stage's stale threshold; null/0 = the default (14).
  staleDays?: number | null
  // The Overview's narrow lanes use xs; the Kanban boards' cards sm.
  size?: 'xs' | 'sm'
}>(), { enteredAt: null, staleDays: null, size: 'xs' })

const { t } = useI18n()
const { dateFormat } = useFormatter()

// daysInStage/isStaleCard read both through new Date(), so a parsed Date
// (the Kanban stores) works as well as the Overview API's ISO strings.
type CardTiming = Parameters<typeof daysInStage>[0]
const timing = computed(() => ({ stage_entered_at: props.enteredAt ?? null, created_at: props.createdAt }) as CardTiming)
const days = computed(() => daysInStage(timing.value))
const stale = computed(() => isStaleCard(timing.value, props.staleDays ?? OVERVIEW_STALE_DAYS))
const tooltip = computed(() => t(
  stale.value ? 'crm.overviewPipeline.card.staleSince' : 'crm.overviewPipeline.card.stageSince',
  { stage: props.stage, date: dateFormat(props.enteredAt ?? props.createdAt), days: days.value, limit: props.staleDays || OVERVIEW_STALE_DAYS },
))
</script>
