<template>
  <!-- Under a hidden filter bar (CrmFilterToggle): says filters still apply,
  so a filtered table never looks complete. Nothing when none apply. -->
  <p v-if="!open && count > 0" class="-mt-2 mb-3 flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)" data-cy="filters-hidden-hint">
    {{ t('global.filtersApplied', { count }, count) }}
    <UButton :label="t('global.showFilters')" variant="link" size="xs" class="px-0" @click="emit('show')" />
    <UButton :label="t('global.table.empty.clearFilters')" variant="link" size="xs" color="neutral" class="px-0" @click="emit('clear')" />
  </p>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  // Whether the filter bar is shown (useFilterBarVisibility).
  open: boolean
  // Active filters, search included (useListFilters' activeCount).
  count: number
}>()

const emit = defineEmits<{ show: [], clear: [] }>()

const { t } = useI18n()
</script>
