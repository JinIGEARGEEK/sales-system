<template>
  <!-- The filter panel every Reports page shares: the glass card, the
  wrapping input row and a built-in Clear button. Inputs go in the default
  slot; the page keeps its own filter refs and passes `show-clear` (any
  filter active) and handles `@clear`. Like CrmFilterBar (design-system
  §5.4) every Input* inside defaults to the small 32px size and carries no
  label above it (placeholder / aria-label instead), so the bar is one short
  row. Below `sm` the inputs stack full width and Clear is a labelled
  full-width button; from `sm` up it's an icon-only square the same height
  as the inputs. -->
  <UCard class="mb-4" :ui="FILTER_PANEL_UI" data-cy="report-filter-bar">
    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
      <slot />
      <template v-if="showClear">
        <UButton
          icon="material-symbols:filter-alt-off-outline"
          variant="outline"
          color="neutral"
          size="sm"
          block
          class="sm:hidden"
          :label="clearLabel"
          data-cy="report-filter-clear-mobile"
          @click="emit('clear')"
        />
        <UTooltip :text="clearLabel">
          <UButton
            icon="material-symbols:filter-alt-off-outline"
            variant="outline"
            color="neutral"
            size="sm"
            square
            class="hidden sm:inline-flex"
            :aria-label="clearLabel"
            data-cy="report-filter-clear"
            @click="emit('clear')"
          />
        </UTooltip>
      </template>
      <!-- After Clear, e.g. a right-aligned (ml-auto) total. -->
      <slot name="trailing" />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { FILTER_PANEL_UI } from '~/constants/ui'

defineProps<{
  // Show the Clear button: bind to the page's "any filter is active".
  showClear: boolean
  // Accessible name / tooltip / mobile label for the Clear button.
  clearLabel: string
}>()

const emit = defineEmits<{
  clear: []
}>()

provide(INPUT_SIZE_KEY, 'sm')
</script>
