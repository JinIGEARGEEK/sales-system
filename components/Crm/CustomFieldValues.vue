<template>
  <!-- Grid cells for the caller's own grid, like CrmCustomFieldInputs. -->
  <div v-for="item in items" :key="item.key" :data-cy="`custom-field-value-${item.key}`">
    <p class="text-(--color-gray)">{{ item.label }}</p>
    <p class="whitespace-pre-wrap">{{ item.value || '-' }}</p>
  </div>
</template>

<script setup lang="ts">
// Read-only custom field values (FR-CRM-081) for a record preview: every
// active definition of `entity`, in display order, '-' when unset.
const props = defineProps<{
  entity: CustomFieldEntity
  values?: CustomFieldValues | null
}>()

const { definitions } = useCustomFields(props.entity)
const display = useCustomFieldDisplay()

const items = computed(() => definitions.value.map(def => ({
  key: def.key,
  label: def.label,
  value: display(def, props.values?.[def.key]),
})))
</script>
