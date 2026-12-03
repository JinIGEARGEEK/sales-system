<template>
  <!-- The Company's last official-registry (DBD) snapshot, read-only, with a
       Refresh that re-reads it for the saved tax ID. -->
  <UCard data-cy="company-registry-card">
    <template #header>
      <div class="flex items-center justify-between gap-2">
        <CardTitle>{{ t('crm.companies.registry.cardTitle') }}</CardTitle>
        <ButtonPrimary
          :label="registry ? t('crm.companies.registry.refresh') : t('crm.companies.registry.check')"
          outline
          small
          fit-content
          icon="material-symbols:refresh"
          :disabled="!canRefresh"
          :loading="refreshing"
          data-cy="company-registry-refresh"
          @click="refresh"
        />
      </div>
    </template>

    <div v-if="registry" class="flex flex-col gap-3 text-sm">
      <UAlert
        v-if="staleTaxId"
        color="warning"
        variant="subtle"
        icon="material-symbols:warning-outline"
        :title="t('crm.companies.registry.taxIdChanged')"
        data-cy="company-registry-stale"
      />
      <div>
        <p class="font-medium">{{ registry.name_th }}</p>
        <p v-if="registry.name_en" class="text-xs text-(--color-gray)">{{ registry.name_en }}</p>
      </div>
      <div class="flex justify-between gap-2">
        <span class="text-(--color-gray)">{{ t('crm.companies.registry.status') }}</span>
        <UBadge :color="registry.operating ? 'success' : 'warning'" variant="subtle" class="shrink-0" data-cy="company-registry-status">{{ registry.status || t('crm.companies.registry.statusUnknown') }}</UBadge>
      </div>
      <div v-for="row in rows" :key="row.label" class="flex justify-between gap-4">
        <span class="shrink-0 text-(--color-gray)">{{ row.label }}</span>
        <span class="text-right">{{ row.value }}</span>
      </div>
      <div v-if="objective" class="flex flex-col gap-1">
        <span class="text-(--color-gray)">{{ t('crm.companies.registry.objective') }}</span>
        <span>{{ objective }}</span>
      </div>
      <div v-if="registry.address" class="flex flex-col gap-1">
        <span class="text-(--color-gray)">{{ t('crm.companies.registry.address') }}</span>
        <span>{{ registry.address }}</span>
      </div>
      <p class="text-xs text-(--color-gray)">{{ t('crm.companies.registry.checkedAt', { date: dateTimeFormat(registry.checked_at), source: t('crm.companies.registry.sourceName') }) }}</p>
    </div>
    <p v-else class="text-sm text-(--color-gray)" data-cy="company-registry-empty">
      {{ canRefresh ? t('crm.companies.registry.emptyWithTaxId') : t('crm.companies.registry.emptyNoTaxId') }}
    </p>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  company: Company
}>()

const { t, locale } = useI18n()
const { dateFormat, dateTimeFormat, currency } = useFormatter()
const { success, error } = useNotify()
const companiesStore = useCompaniesStore()
const registryError = useCompanyRegistryError()

const registry = computed(() => props.company.registry ?? null)
// Refresh reads the *saved* tax ID; an unsaved edit on the form doesn't count.
const savedTaxId = computed(() => normalizeTaxId(props.company.tax_id ?? ''))
const canRefresh = computed(() => isValidThaiTaxId(savedTaxId.value))
// The snapshot belongs to an earlier tax ID (it was changed since).
const staleTaxId = computed(() => !!registry.value && registry.value.juristic_id !== savedTaxId.value)

const objective = computed(() => {
  const r = registry.value
  if (!r) return ''
  const text = (locale.value === 'en' && r.objective_en) || r.objective_th || r.objective_en
  return [r.objective_code, text].filter(Boolean).join(' · ')
})

const rows = computed(() => {
  const r = registry.value
  if (!r) return []
  return [
    { label: t('crm.companies.registry.juristicId'), value: r.juristic_id },
    { label: t('crm.companies.registry.juristicType'), value: r.juristic_type },
    { label: t('crm.companies.registry.registeredOn'), value: r.registered_on ? dateFormat(dateOnlyToLocalNoon(r.registered_on)) : '' },
    { label: t('crm.companies.registry.registeredCapital'), value: r.registered_capital != null ? currency(r.registered_capital) : '' },
    { label: t('crm.companies.registry.paidUpCapital'), value: r.paid_up_capital != null ? currency(r.paid_up_capital) : '' },
  ].filter(row => row.value)
})

const refreshing = ref(false)
const refresh = async () => {
  if (!canRefresh.value || refreshing.value) return
  refreshing.value = true
  try {
    await companiesStore.refreshRegistry(props.company.id)
    success(t('crm.companies.registry.refreshSuccess'))
  } catch (err) {
    error(registryError(err))
  } finally {
    refreshing.value = false
  }
}
</script>
