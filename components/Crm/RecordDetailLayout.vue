<template>
  <!-- The shared shell of a record detail page (Deal, Lead, Company): the
       header (PageHeader: title, badges, actions), a read-only summary strip
       of the facts a salesperson needs first (one tile per fact on an even
       grid, so neighbouring facts never run together), the tabs, then the main
       content beside a right rail (next step, recent activity, linked
       records). Without a #rail the main content takes the full width. -->
  <div data-cy="record-detail">
    <slot name="header" />
    <section
      v-if="$slots.summary"
      class="mb-4 grid grid-cols-2 gap-2 rounded-xl bg-white p-3 shadow-sm sm:grid-cols-3 lg:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]"
      :aria-label="t('crm.components.recordDetail.summaryLabel')"
      data-cy="record-summary"
    >
      <slot name="summary" />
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
</script>
