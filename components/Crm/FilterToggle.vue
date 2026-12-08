<template>
  <!-- Shows or hides a list page's filter bar (useFilterBarVisibility).
  While hidden it stands out as an outlined pill like the header's other
  actions (ButtonPrimary outline: white, 2px primary ring), unlike the quiet
  ghost "Hide filters", so the way back to the filters is easy to spot; its
  badge counts the filters still applied to the table. -->
  <UButton
    :icon="open ? 'material-symbols:filter-list-off' : 'material-symbols:filter-list'"
    :label="open ? t('global.hideFilters') : t('global.showFilters')"
    :variant="open ? 'ghost' : 'outline'"
    :color="open ? 'neutral' : 'primary'"
    :class="{ 'rounded-full bg-white px-4 font-medium ring-2 ring-primary hover:bg-(--color-light-gray-1)': !open }"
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
