<template>
  <!-- The Companies/Contacts "Import" button: any CSV/Excel file through the
  column-mapping import, or a FlowAccount address book through its own
  importer (FR-CRM-014). -->
  <!-- `hide-trigger`: the page draws the button itself (CrmHeaderActions,
  from the exposed `items`) and this only hosts the two import dialogs. -->
  <UDropdownMenu v-if="!hideTrigger" :items="items" :content="{ align: 'end' }">
    <ButtonPrimary
      :label="label"
      icon="material-symbols:upload-file-outline"
      trailing-icon="material-symbols:keyboard-arrow-down"
      outline
      data-cy="import-menu"
    />
  </UDropdownMenu>

  <LazyCrmImportMappedModal
    v-model:open="mappedOpen"
    @imported="emit('mappedImported')"
  />
  <LazyCrmImportContactsModal
    v-model:open="flowAccountOpen"
    @imported="emit('imported', $event)"
  />
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'

withDefaults(defineProps<{
  label?: string
  hideTrigger?: boolean
}>(), { label: '', hideTrigger: false })

const emit = defineEmits<{
  // The FlowAccount import finished (it closes itself).
  imported: [summary: { companies: number, contacts: number }]
  // The mapped import finished; its dialog stays open on the result.
  mappedImported: []
}>()

const { t } = useI18n()
const mappedOpen = ref(false)
const flowAccountOpen = ref(false)

const items = computed<DropdownMenuItem[]>(() => [
  {
    label: t('crm.components.importMenu.mapped'),
    icon: 'material-symbols:table-convert-outline',
    onSelect: () => { mappedOpen.value = true },
  },
  {
    label: t('crm.components.importMenu.flowAccount'),
    icon: 'material-symbols:contacts-outline',
    onSelect: () => { flowAccountOpen.value = true },
  },
])

defineExpose({ items })
</script>
