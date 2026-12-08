<template>
  <!-- Shows or hides a list page's filter bar (useFilterBarVisibility).
  While hidden, the badge counts the filters still applied to the table. -->
  <UButton
    :icon="open ? 'material-symbols:filter-list-off' : 'material-symbols:filter-list'"
    :label="open ? t('global.hideFilters') : t('global.showFilters')"
    variant="ghost"
    color="neutral"
    :aria-expanded="open"
    :aria-controls="controls"
    data-cy="filter-toggle"
    @click="emit('toggle')"
  >
    <template v-if="!open && count > 0" #trailing>
      <UBadge :label="count" size="xs" color="primary" variant="solid" data-cy="filter-toggle-count" />
    </template>
  </UButton>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{
  open: boolean
  // Active filters, search included (useListFilters' activeCount).
  count?: number
  // The filter bar's id.
  controls?: string
}>(), { count: 0, controls: undefined })

const emit = defineEmits<{ toggle: [] }>()

const { t } = useI18n()
</script>
