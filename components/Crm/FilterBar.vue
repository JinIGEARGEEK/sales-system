<template>
  <!-- The search/filter bar above a list (design-system §5.4): a compact
  glass card, and every Input* inside defaults to the small size (32px, the
  height of CrmStatusPill), so search, selects and pills line up in one
  short row. -->
  <UCard :ui="FILTER_PANEL_UI" data-cy="filter-bar">
    <slot />
  </UCard>
</template>

<script setup lang="ts">
import { FILTER_PANEL_UI } from '~/constants/ui'

provide(INPUT_SIZE_KEY, 'sm')
</script>
