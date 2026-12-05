<template>
  <h3 class="mb-2 flex items-center justify-between gap-2 border-b border-(--color-light-gray-2) pb-2">
    <span class="flex min-w-0 flex-wrap items-center gap-2">
      <span class="text-sm font-medium text-(--color-black)">{{ title }}</span>
      <DashboardScopeTag v-if="scope" :label="scope" />
    </span>
    <NuxtLink
      v-if="linkTo"
      :to="linkTo"
      class="flex shrink-0 items-center gap-0.5 text-xs font-medium text-(--color-primary) hover:underline"
    >
      {{ linkText }}
      <UIcon name="material-symbols:arrow-forward-rounded" class="size-3.5" />
    </NuxtLink>
  </h3>
</template>

<script setup lang="ts">
withDefaults(defineProps<{
  title: string
  // Omit for a title-only header (most dashboard sections); pass both
  // linkTo/linkText to add a "view full report"-style deep link.
  linkTo?: string
  linkText?: string
  // A section that ignores the filter bar says so ("Ignores filters").
  scope?: string
}>(), {
  linkTo: undefined,
  linkText: undefined,
  scope: undefined,
})
</script>
