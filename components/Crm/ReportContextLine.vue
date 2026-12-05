<template>
  <!-- One quiet line above a report's results saying what they cover:
  "1 Oct 2569 - 30 Nov 2569 · 63 deals", or "All time · 63 items" when the
  report has no date range set. Dates are Buddhist era like the rest of the
  app. -->
  <p class="mb-3 text-xs text-(--color-gray)" data-cy="report-context-line">
    <span data-cy="report-context-range">{{ rangeText }}</span>
    <span aria-hidden="true"> · </span>
    <span data-cy="report-context-count">{{ countText }}</span>
  </p>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  // The report's date filter as YYYY-MM-DD ('' = open ended).
  dateFrom?: string
  dateTo?: string
  count: number
  // What `count` counts.
  unit?: 'items' | 'deals' | 'leads'
}>(), { dateFrom: '', dateTo: '', unit: 'items' })

const { t, locale } = useI18n()
const { numberFormat } = useFormatter()

const formatDay = (value: string) => dayjs(value).locale(locale.value === 'th' ? 'th' : 'en').format('D MMM BBBB')

const rangeText = computed(() => {
  if (props.dateFrom && props.dateTo) return t('crm.reports.context.range', { from: formatDay(props.dateFrom), to: formatDay(props.dateTo) })
  if (props.dateFrom) return t('crm.reports.context.from', { from: formatDay(props.dateFrom) })
  if (props.dateTo) return t('crm.reports.context.until', { to: formatDay(props.dateTo) })
  return t('crm.reports.context.allTime')
})

const countText = computed(() => t(`crm.reports.context.${props.unit}`, { count: numberFormat(props.count) }))
</script>
