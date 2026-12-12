<template>
  <!-- A record's company in a table cell or summary strip: the name, a
       muted "No company" when the record has none, a muted "Unnamed
       company" for a Company with a blank name (useCompanyName). Pass
       `companyId` (looked up in the companies store) or `name` (already
       joined by the API) plus `hasCompany`. -->
  <span :class="muted ? 'text-(--color-gray)' : ''" :title="label" data-cy="company-label">{{ label }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = withDefaults(defineProps<{
  companyId?: number | null
  // The company's name when the caller already has it (else looked up by id).
  name?: string | null
  // With `name`: whether the record has a company at all.
  hasCompany?: boolean
}>(), { companyId: null, name: undefined, hasCompany: undefined })

const { companyName, isUnnamed, companyLabelById } = useCompanyName()
const { t } = useI18n()

const linked = computed(() => props.hasCompany ?? Boolean(props.companyId))
const label = computed(() => {
  if (!linked.value) return t('global.noCompany')
  return props.name !== undefined ? companyName(props.name) : companyLabelById(props.companyId)
})
const muted = computed(() => !linked.value || (props.name !== undefined && isUnnamed(props.name)) || label.value === t('global.unnamedCompany'))
</script>
