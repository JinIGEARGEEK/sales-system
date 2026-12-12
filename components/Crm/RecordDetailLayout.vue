<template>
  <!-- The shared shell of a record detail page (Deal, Lead, Company): the
       header (PageHeader: title, badges, actions), a read-only summary strip
       of the facts a salesperson needs first (one tile per fact on an even
       grid, so neighbouring facts never run together), the tabs, then the main
       content beside a right rail (next step, recent activity, linked
       records). Without a #rail the main content takes the full width. -->
  <div data-cy="record-detail">
    <slot name="header" />
    <!-- From sm up the columns are balanced (useBalancedGrid): as many
         ≥12rem tiles per row as fit, spread so the rows come out even
         (8 tiles → 4 + 4, not 6 + 2). Phones keep 2 columns. -->
    <section
      v-if="$slots.summary"
      ref="summaryEl"
      class="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 shadow-sm sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))]"
      :style="gridStyle"
      :aria-label="t('crm.components.recordDetail.summaryLabel')"
      data-cy="record-summary"
    >
      <slot name="summary" />
      <!-- Phones: the less urgent tiles (phone-secondary) fold behind this. -->
      <button
        v-if="collapse.secondaryCount.value > 0"
        type="button"
        class="col-span-full flex cursor-pointer items-center justify-center gap-1 rounded-lg py-1 text-xs text-(--color-primary) hover:bg-(--color-primary-bg) focus-visible:outline-2 focus-visible:outline-(--color-primary) md:hidden"
        :aria-expanded="collapse.expanded.value"
        data-cy="record-summary-more"
        data-grid-extra="true"
        @click="collapse.expanded.value = !collapse.expanded.value"
      >
        {{ collapse.expanded.value ? t('crm.components.recordDetail.summaryLess') : t('crm.components.recordDetail.summaryMore', { count: collapse.secondaryCount.value }, collapse.secondaryCount.value) }}
        <UIcon :name="collapse.expanded.value ? 'material-symbols:expand-less' : 'material-symbols:expand-more'" class="size-4" />
      </button>
    </section>
    <slot name="tabs" />
    <div v-if="$slots.rail" class="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div class="min-w-0 lg:col-span-3">
        <slot />
      </div>
      <aside
        class="flex min-w-0 flex-col gap-4 lg:col-span-2"
        :aria-label="t('crm.components.recordDetail.railLabel')"
        data-cy="record-rail"
      >
        <slot name="rail" />
      </aside>
    </div>
    <slot v-else />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const collapse = provideSummaryCollapse()
const summaryEl = ref<HTMLElement | null>(null)
// 12rem tiles, gap-2 (8px), from Tailwind's sm (640px).
const { gridStyle } = useBalancedGrid(summaryEl, { minTilePx: 192, gapPx: 8, fromPx: 640 })
</script>
