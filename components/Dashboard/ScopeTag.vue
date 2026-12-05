<template>
  <!-- Marks a Dashboard widget whose figures don't follow the filter bar
  (e.g. "Ignores filters", "Whole year"), so a filtered view doesn't read as
  if every number on the page was filtered. -->
  <UTooltip :text="t('crm.dashboard.scopeTooltip')">
    <span
      class="inline-flex shrink-0 items-center gap-1 rounded-full bg-(--color-light-gray-1) px-2 py-0.5 text-[11px] font-normal text-(--color-gray)"
      tabindex="0"
      data-cy="dashboard-scope-tag"
    >
      <UIcon name="material-symbols:filter-alt-off-outline" class="size-3" aria-hidden="true" />
      {{ label }}
    </span>
  </UTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ label: string }>()

const { t } = useI18n()
</script>
