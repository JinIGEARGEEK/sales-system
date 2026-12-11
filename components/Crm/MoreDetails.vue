<template>
  <!-- A record form's optional groups (Business Unit, ad attribution, scoring
       facts, tax/registry details) folded behind one "More details" toggle.
       Starts closed while every field inside is empty and opens once any has
       a value or a validation/API error lands on one of `fields`. v-show, not
       v-if: the inputs stay mounted, so their rules still run and
       useApiFieldErrors can still mark them. Spans the form grid's columns. -->
  <div class="rounded-lg border border-(--color-light-gray-2) md:col-span-2" data-cy="more-details">
    <button
      type="button"
      class="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-(--color-light-gray-1) focus-visible:outline-2 focus-visible:outline-(--color-primary)"
      :aria-expanded="open"
      :aria-controls="contentId"
      data-cy="more-details-toggle"
      @click="open = !open"
    >
      <span class="flex min-w-0 flex-col">
        <span class="text-sm font-medium">{{ t('crm.components.recordDetail.moreDetails.title') }}</span>
        <span v-if="hint && !open" class="truncate text-xs text-(--color-gray)">{{ hint }}</span>
      </span>
      <UIcon :name="open ? 'material-symbols:expand-less' : 'material-symbols:expand-more'" class="size-5 shrink-0 text-(--color-gray)" aria-hidden="true" />
    </button>
    <div
      v-show="open"
      :id="contentId"
      class="grid grid-cols-1 gap-3 border-t border-(--color-light-gray-2) p-3 md:grid-cols-2"
      data-cy="more-details-content"
    >
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useFormErrors } from 'vee-validate'

const props = defineProps<{
  // Whether any field inside has a value: the section opens when it does.
  filled: boolean
  // The `name`s of the inputs inside; an error on one opens the section.
  fields: readonly string[]
  // What's inside, shown under the title while closed.
  hint?: string
}>()

const { t } = useI18n()
const contentId = useId()
const errors = useFormErrors()

const open = ref(props.filled)
// Opens, never closes by itself: a value loading in (the record arrives
// after mount) or typed in keeps it open; collapsing is the user's call.
watch(() => props.filled, (filled) => {
  if (filled) open.value = true
})
watch(() => props.fields.some(name => Boolean(errors.value[name as keyof typeof errors.value])), (hasError) => {
  if (hasError) open.value = true
})

defineExpose({ open })
</script>
