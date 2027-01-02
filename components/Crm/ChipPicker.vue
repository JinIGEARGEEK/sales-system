<template>
  <!-- Pick any of a short fixed list by tapping chips: quicker on a call
  than a dropdown, and every choice is in view. -->
  <div role="group" :aria-label="label">
    <p class="mb-1 text-sm">{{ label }}</p>
    <div class="flex flex-wrap gap-1.5" :data-cy="dataCy">
      <button
        v-for="option in options"
        :key="option.value"
        type="button"
        :disabled="disabled"
        :aria-pressed="modelValue.includes(option.value)"
        class="rounded-full px-3 py-1 text-sm ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-(--color-primary) disabled:cursor-default"
        :class="[
          modelValue.includes(option.value)
            ? 'bg-(--color-primary-bg) text-(--color-primary) ring-(--color-primary)'
            : 'bg-white text-(--color-dark-gray) ring-(--color-light-gray-2)',
          disabled ? '' : 'cursor-pointer hover:ring-(--color-primary)',
        ]"
        :data-cy="`${dataCy}-${option.value}`"
        @click="toggle(option.value)"
      >
        {{ option.label }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts" generic="T extends string">
const props = withDefaults(defineProps<{
  modelValue: T[]
  options: { value: T, label: string }[]
  label: string
  disabled?: boolean
  dataCy?: string
}>(), { dataCy: 'chip-picker' })
const emit = defineEmits<{ 'update:modelValue': [value: T[]] }>()

const toggle = (value: T) => emit('update:modelValue', props.modelValue.includes(value)
  ? props.modelValue.filter(picked => picked !== value)
  : [...props.modelValue, value])
</script>
