<template>
  <!-- A KPI with nothing to measure yet: neutral words in place of a
  misleading 0 / 0.0x / 0% (useDashboardKpis.ts, design-system §7). -->
  <span class="text-sm font-normal text-(--color-gray)" :data-cy="`dashboard-kpi-${reason}`">
    {{ t(reason === 'noTarget' ? 'crm.dashboard.noTargetSet' : 'crm.dashboard.notEnoughData') }}
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  reason: 'noData' | 'noTarget'
}>()

const { t } = useI18n()
</script>
