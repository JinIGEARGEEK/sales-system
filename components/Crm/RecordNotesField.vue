<template>
  <!-- The `notes` box of a Lead, Potential Customer or Company (create and
  detail forms): the rich-text editor with this app's settings for a record
  note: four rows, no @mentions (they are for Activity notes and comments)
  and no mention hint, always optional. label, placeholder and data-cy pass
  through to CrmRichTextEditor. Show a saved note with CrmRichText. -->
  <CrmRichTextEditor v-model="model" name="notes" rows="4" :mentions="false" :hint="false" />
</template>

<script setup lang="ts">
const model = defineModel<string>({ default: '' })
</script>
