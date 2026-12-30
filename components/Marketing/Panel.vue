<template>
  <!-- A titled card of the marketing pages: title, one line saying which
  period and channel it covers, then the content. -->
  <UCard :ui="{ ...GLASS_PANEL_UI, body: 'p-4 sm:p-4' }">
    <div class="mb-3 flex flex-wrap items-start justify-between gap-2">
      <div class="min-w-0">
        <CardTitle>{{ title }}</CardTitle>
        <p v-if="hint" class="text-xs text-(--color-gray)">{{ hint }}</p>
      </div>
      <slot name="actions" />
    </div>
    <slot />
  </UCard>
</template>

<script setup lang="ts">
import { GLASS_PANEL_UI } from '~/constants/ui'

defineProps<{ title: string, hint?: string }>()
</script>
