<template>
  <!-- "Fetch from DBD": looks the typed tax ID up in the official registry
       and previews what it would fill. One grid cell, placed right of the
       Tax ID input (CrmCompanyTaxFields' #tax-id-action slot); md:pt-6
       skips the label row so the button lines up with the input. -->
  <div class="flex flex-col items-start gap-1 md:pt-6">
    <ButtonPrimary
      :label="t('crm.companies.registry.lookup')"
      outline
      fit-content
      icon="material-symbols:travel-explore"
      :disabled="!canLookup"
      :loading="looking"
      data-cy="company-registry-lookup"
      @click="lookup"
    />
    <p v-if="error" class="text-xs text-(--color-danger-text)" role="status" data-cy="company-registry-lookup-error">{{ error }}</p>
    <p v-else class="text-xs text-(--color-gray)">{{ canLookup ? t('crm.companies.registry.lookupHint') : t('crm.companies.registry.lookupNeedsTaxId') }}</p>

    <UModal v-model:open="previewOpen" :title="t('crm.companies.registry.previewTitle')" :description="t('crm.companies.registry.source')">
      <template #body>
        <div v-if="snap" class="flex flex-col gap-4" data-cy="company-registry-preview">
          <div class="flex flex-col gap-1 text-sm">
            <p class="font-medium">{{ snap.name_th }}</p>
            <p v-if="snap.name_en" class="text-(--color-gray)">{{ snap.name_en }}</p>
            <div class="mt-1 flex flex-wrap items-center gap-2">
              <UBadge :color="snap.operating ? 'success' : 'warning'" variant="subtle">{{ snap.status || t('crm.companies.registry.statusUnknown') }}</UBadge>
              <span v-if="snap.juristic_type" class="text-xs text-(--color-gray)">{{ snap.juristic_type }}</span>
            </div>
          </div>
          <UAlert
            v-if="!snap.operating"
            color="warning"
            variant="subtle"
            icon="material-symbols:warning-outline"
            :title="t('crm.companies.registry.notOperating')"
            data-cy="company-registry-not-operating"
          />

          <div v-if="proposals.length" class="flex flex-col gap-3">
            <p class="text-sm">{{ t('crm.companies.registry.chooseFields') }}</p>
            <div v-for="p in proposals" :key="p.field" class="flex flex-col gap-1 rounded-lg p-3 ring-1 ring-(--color-card-border)">
              <UCheckbox v-model="p.checked" :label="t(`crm.companies.registry.fields.${p.field}`)" :data-cy="`company-registry-fill-${p.field}`" />
              <p class="ml-6 text-sm">{{ p.proposed }}</p>
              <p v-if="p.current" class="ml-6 text-xs text-(--color-gray)">{{ t('crm.companies.registry.currentValue', { value: p.current }) }}</p>
            </div>
          </div>
          <p v-else class="text-sm text-(--color-gray)" data-cy="company-registry-nothing-to-fill">{{ t('crm.companies.registry.nothingToFill') }}</p>
          <p class="text-xs text-(--color-gray)">{{ t('crm.companies.registry.noPostcode') }}</p>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-3">
          <ButtonPrimary :label="t('crm.companies.registry.cancel')" cancel @click="previewOpen = false" />
          <ButtonPrimary
            v-if="proposals.length"
            :label="t('crm.companies.registry.apply')"
            :disabled="!proposals.some(p => p.checked)"
            data-cy="company-registry-apply"
            @click="apply"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  taxId: string
  // The form's current values for the fields a registry entry can fill.
  form: Record<CompanyRegistryFillField, string>
}>()

const emit = defineEmits<{
  // The fields the user ticked, with the registry's values.
  apply: [changes: Partial<Record<CompanyRegistryFillField, string>>]
  // Every successful lookup, so the page can store the snapshot on save.
  found: [snap: CompanyRegistry]
}>()

const { t } = useI18n()
const companiesStore = useCompaniesStore()
const registryError = useCompanyRegistryError()

const canLookup = computed(() => isValidThaiTaxId(props.taxId))
const looking = ref(false)
const error = ref('')
const snap = ref<CompanyRegistry | null>(null)
const proposals = ref<CompanyRegistryFillProposal[]>([])
const previewOpen = ref(false)

// A different tax ID makes an earlier answer stale.
watch(() => props.taxId, () => { error.value = '' })

const lookup = async () => {
  if (!canLookup.value || looking.value) return
  looking.value = true
  error.value = ''
  try {
    const found = await companiesStore.registryLookup(normalizeTaxId(props.taxId))
    snap.value = found
    proposals.value = registryFillProposals(found, props.form)
    emit('found', found)
    previewOpen.value = true
  } catch (err) {
    error.value = registryError(err)
  } finally {
    looking.value = false
  }
}

const apply = () => {
  const changes: Partial<Record<CompanyRegistryFillField, string>> = {}
  for (const p of proposals.value) {
    if (p.checked) changes[p.field] = p.proposed
  }
  emit('apply', changes)
  previewOpen.value = false
}
</script>
