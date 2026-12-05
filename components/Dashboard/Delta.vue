<template>
  <!-- "▲ 12% vs previous period": green up, red down (for these figures
  higher is better), gray when flat or when the previous period was empty.
  The arrow is text, so the direction never reads from color alone. -->
  <span v-if="delta" class="inline-flex items-center gap-0.5" :class="toneClass" data-cy="dashboard-delta">
    <template v-if="delta.direction === 'new'">{{ t('crm.dashboard.deltaNoPrevious') }}</template>
    <template v-else-if="delta.direction === 'flat'">{{ t('crm.dashboard.deltaFlat') }}</template>
    <template v-else>
      {{ t('crm.dashboard.deltaVsPrevious', { change: `${delta.direction === 'up' ? '▲' : '▼'} ${kind === 'points' ? t('crm.dashboard.deltaPoints', { value: delta.value }) : `${delta.value}%`}` }) }}
    </template>
  </span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { PeriodDelta } from '~/composables/utils/useDashboardDelta'

const props = defineProps<{
  delta: PeriodDelta | null
  kind: 'percent' | 'points'
}>()

const { t } = useI18n()

const toneClass = computed(() => {
  if (props.delta?.direction === 'up') return 'text-(--color-success-text)'
  if (props.delta?.direction === 'down') return 'text-(--color-danger-text)'
  return 'text-(--color-gray)'
})
</script>
