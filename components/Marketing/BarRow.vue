<template>
  <!-- A label, its bar and its value; `mark` draws a tick at a reference
  level (the channel's normal, the average ROAS) on the same scale. -->
  <div class="grid grid-cols-[minmax(0,1fr)_minmax(3rem,32%)_auto] items-center gap-3 text-sm">
    <span class="line-clamp-2 break-words" :title="label"><slot name="label">{{ label }}</slot></span>
    <span class="relative h-2.5 rounded-r bg-(--color-light-gray-1)" aria-hidden="true">
      <span class="absolute inset-y-0 left-0 rounded-r" :class="barClass" :style="{ width: `${share(value)}%` }" />
      <span v-if="mark" class="absolute -inset-y-1 border-l-2 border-(--color-dark-gray)" :style="{ left: `${share(mark)}%` }" />
    </span>
    <span class="min-w-14 text-right tabular-nums"><slot /></span>
  </div>
</template>

<script setup lang="ts">
const props = withDefaults(defineProps<{
  label?: string
  value: number
  // The scale's end, shared by the rows of one list.
  max: number
  mark?: number
  barClass?: string
}>(), { label: '', mark: 0, barClass: 'bg-(--color-info-toast)' })

const share = (value: number) => Math.min(100, Math.max(0, (value / Math.max(props.max, 1e-9)) * 100))
</script>
