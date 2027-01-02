<template>
  <!-- What is left after the work is paid for, for managers only: the API
  sends a day's cost to nobody else. One row per price being compared. -->
  <div v-if="hasRole(...MANAGER_ROLES)" class="rounded-lg border border-(--color-light-gray-2) p-3 text-sm" data-cy="margin-card">
    <div class="mb-1 flex flex-wrap items-center justify-between gap-2">
      <span class="font-medium">{{ t('scoping.margin.title') }}</span>
      <span class="flex items-center gap-1 text-xs text-(--color-gray)">
        <UIcon name="material-symbols:lock-outline" class="size-3.5" aria-hidden="true" />{{ t('scoping.margin.managersOnly') }}
      </span>
    </div>
    <p v-if="cost === null" class="text-xs text-(--color-gray)" data-cy="margin-no-cost">{{ t('scoping.margin.noCost') }}</p>
    <template v-else>
      <div v-for="row in margins" :key="row.key" class="flex flex-wrap items-baseline justify-between gap-x-3" :data-cy="`margin-${row.key}`">
        <span class="text-(--color-gray)">{{ row.label }}</span>
        <span class="tabular-nums" :class="row.amount < 0 ? 'text-(--color-danger-text)' : ''">
          <span v-if="row.amount < 0" class="mr-1 text-xs">{{ t('scoping.margin.loss') }}</span>{{ t('scoping.margin.value', { amount: currency(row.amount), percent: row.percent }) }}
        </span>
      </div>
      <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.margin.hint') }}</p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'

const props = defineProps<{
  // null = a role in use has no day cost.
  cost: number | null
  // `revenue` is before VAT and after discounts.
  rows: { key: string, label: string, revenue: number }[]
}>()

const { t } = useI18n()
const { currency } = useFormatter()
const { hasRole } = useRole()

const margins = computed(() => (props.cost === null ? [] : props.rows
  .filter(row => row.revenue > 0)
  .map(row => ({ ...row, ...marginOf(row.revenue, props.cost!) }))))
</script>
