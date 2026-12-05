<template>
  <!-- The first thing on the Sales tab: what needs action now. Only the
  checks with something in them are shown (as highlighted pills); when every
  check is 0 the strip is a single "all clear" line. Counts ignore the filter
  bar (they're the Reports hub's checks). -->
  <section class="mb-6 flex flex-wrap items-center gap-2" :aria-label="t('crm.dashboard.sectionRiskAlerts')" data-cy="dashboard-attention">
    <span class="mr-1 flex items-center gap-1.5 text-sm font-medium text-(--color-black)">
      <UIcon
        :name="allClear ? 'material-symbols:check-circle-outline' : 'material-symbols:notification-important-outline'"
        class="size-4"
        :class="allClear ? 'text-(--color-success-toast)' : 'text-(--color-warning-hover)'"
        aria-hidden="true"
      />
      {{ t('crm.dashboard.sectionRiskAlerts') }}
    </span>

    <template v-if="loading">
      <USkeleton v-for="i in 3" :key="`attention-skeleton-${i}`" class="h-7 w-36 rounded-full" />
    </template>
    <span v-else-if="allClear" class="text-sm text-(--color-gray)" data-cy="dashboard-attention-clear">
      {{ t('crm.dashboard.attentionAllClear') }}
    </span>
    <template v-else>
      <NuxtLink
        v-for="item in activeItems"
        :key="item.key"
        :to="item.path"
        class="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm transition-colors"
        :class="item.tone === 'error'
          ? 'border-(--color-danger-toast)/40 bg-(--color-danger-toast)/10 hover:bg-(--color-danger-toast)/20'
          : 'border-(--color-warning-hover)/40 bg-(--color-warning-toast)/20 hover:bg-(--color-warning-toast)/35'"
        :data-cy="`dashboard-attention-${item.key}`"
      >
        <UIcon :name="item.icon" class="size-4 shrink-0" :class="item.tone === 'error' ? 'text-(--color-danger-text)' : 'text-(--color-warning-hover)'" aria-hidden="true" />
        <span>{{ item.title }}</span>
        <span class="font-medium" :class="item.tone === 'error' ? 'text-(--color-danger-text)' : 'text-(--color-black)'">{{ item.count }}</span>
        <span v-if="item.amount" class="text-xs text-(--color-gray)">· {{ currencyCompact(item.amount) }}</span>
      </NuxtLink>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  counts: Record<string, number | null>
  // The money behind a check (stalled deal value, outstanding balance…),
  // when its report has a money column.
  amounts?: Record<string, number | null>
}>()

const { currencyCompact } = useFormatter()

// Same catalog as the Reports hub's "Needs Attention" (stores/attentionCounts.ts),
// so the two can't drift apart. A computed so titles follow a locale switch.
const items = computed(() => ATTENTION_ITEMS.map(item => ({
  key: item.key,
  path: item.path,
  icon: item.icon,
  title: t(`crm.reports.${item.key}.cardTitle`),
  count: props.counts[item.key] ?? null,
  amount: props.amounts?.[item.key] ?? null,
})))

const loading = computed(() => items.value.some(item => item.count === null))
const activeItems = computed(() => items.value
  .filter(item => (item.count ?? 0) > 0)
  .map(item => ({ ...item, tone: badgeColor(item.count ?? 0) === 'error' ? 'error' as const : 'warning' as const })))
const allClear = computed(() => !loading.value && activeItems.value.length === 0)
</script>
