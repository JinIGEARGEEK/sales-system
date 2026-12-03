<template>
  <!-- A long record form's Save row, stuck to the bottom of the screen while
       the form is in view, so saving never needs a scroll to the end. Once
       something has changed it says so and offers Discard. Sits inside the
       <Form> (Save is its submit button, so every field's rules still run)
       as the last child of a ContainerTemplate (p-5), whose padding the
       negative margins span. -->
  <div
    class="sticky bottom-0 z-10 -mx-5 -mb-5 mt-4 flex flex-wrap items-center gap-3 rounded-b-xl border-t px-5 py-3 backdrop-blur-xl transition-colors"
    :class="dirty ? 'border-(--color-warning-hover)/40 bg-(--color-warning-bg)/95' : 'border-(--color-light-gray-2) bg-white/90'"
    data-cy="form-save-bar"
  >
    <p v-if="dirty" class="mr-auto flex items-center gap-1.5 text-sm text-(--color-dark-gray)" data-cy="form-save-bar-dirty">
      <span class="size-2 shrink-0 rounded-full bg-(--color-warning-hover)" />
      {{ t('global.unsavedChanges') }}
    </p>
    <div class="flex flex-wrap items-center gap-2" :class="dirty ? '' : 'mr-auto'">
      <ButtonPrimary :label="saveLabel" type="submit" :loading="loading" fit-content :data-cy="saveDataCy" />
      <ButtonPrimary v-if="dirty" :label="t('global.discardChanges')" cancel fit-content type="button" data-cy="form-save-bar-discard" @click="emit('discard')" />
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  dirty: boolean
  loading?: boolean
  saveLabel: string
  saveDataCy?: string
}>()

const emit = defineEmits<{ discard: [] }>()

const { t } = useI18n()
</script>
