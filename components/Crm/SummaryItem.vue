<template>
  <!-- One fact in a record's summary strip (CrmRecordDetailLayout): its own
       light tile, a small gray label over its value, so each fact reads as
       one unit on the strip's grid. `tone` colours the value for a warning
       (e.g. "No close date") or an overdue/stale figure. -->
  <div class="flex min-w-0 flex-col gap-1 rounded-lg bg-(--color-light-gray-1) px-3 py-2" :data-cy="dataCy">
    <span class="flex items-center gap-1 text-xs text-(--color-gray)">
      <UIcon v-if="icon" :name="icon" class="size-3.5 shrink-0" aria-hidden="true" />
      {{ label }}
    </span>
    <span class="flex min-w-0 flex-wrap items-center gap-1.5 text-sm" :class="TONE_CLASS[tone]" data-cy="summary-item-value">
      <slot>{{ value }}</slot>
    </span>
  </div>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  label: string
  value?: string
  icon?: string
  tone?: 'default' | 'muted' | 'warning' | 'error'
  dataCy?: string
}>(), {
  value: '',
  icon: undefined,
  tone: 'default',
  dataCy: undefined,
})

const TONE_CLASS = {
  default: 'font-medium text-(--color-dark-gray)',
  muted: 'text-(--color-gray)',
  warning: 'font-medium text-amber-700',
  error: 'font-medium text-(--color-danger-text)',
} as const
</script>
