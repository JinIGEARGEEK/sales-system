<template>
  <UCard class="mb-4" :ui="GLASS_PANEL_UI" data-cy="estimate-roles-panel">
    <template #header>
      <div class="flex items-center justify-between gap-3">
        <div>
          <CardTitle>{{ t('scoping.rates.heading') }}</CardTitle>
          <p class="text-sm text-(--color-gray)">{{ t('scoping.rates.hint') }}</p>
        </div>
        <ButtonPrimary :label="t('scoping.rates.add')" icon="material-symbols:add" small fit-content data-cy="rate-add" @click="openEdit(null)" />
      </div>
    </template>
    <div v-if="loading && roles.length === 0" class="flex flex-col gap-2"><USkeleton v-for="n in 3" :key="n" class="h-12 w-full rounded-lg" /></div>
    <TableEmpty v-else-if="roles.length === 0" icon="material-symbols:calculate-outline" :title="t('scoping.rates.empty')" :description="t('scoping.rates.emptyHint')" data-cy-suffix="-rates" />
    <ul v-else class="divide-y divide-(--color-light-gray-2)">
      <li v-for="role in roles" :key="role.id" class="flex items-center justify-between gap-3 py-2.5" :data-cy="`rate-${role.id}`">
        <div class="min-w-0">
          <p class="flex flex-wrap items-center gap-2 text-sm break-words">{{ role.name }}<UBadge v-if="!role.is_active" size="sm" color="neutral" variant="outline">{{ t('scoping.rates.inactive') }}</UBadge></p>
          <p class="text-xs text-(--color-gray)">
            {{ t('scoping.rates.perDay', { amount: currency(role.day_rate) }) }} · {{ role.day_cost === null ? t('scoping.rates.noCost') : t('scoping.rates.cost', { amount: currency(role.day_cost) }) }}
          </p>
        </div>
        <UButton size="sm" color="neutral" variant="ghost" icon="material-symbols:edit-outline" :aria-label="t('scoping.rates.edit', { name: role.name })" :data-cy="`rate-edit-${role.id}`" @click="openEdit(role)" />
      </li>
    </ul>
  </UCard>
  <CrmEstimateRoleModal v-model:open="modalOpen" :role="editing" @submit="onSave" />
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'

// The rate card estimates are priced from. A role is switched off rather
// than deleted: saved estimates still name it.
defineProps<{ loading: boolean }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { currency } = useFormatter()
const scopingStore = useScopingStore()

const roles = computed(() => [...scopingStore.roles].sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.name.localeCompare(b.name)))
const modalOpen = ref(false)
const editing = ref<EstimateRole | null>(null)
const openEdit = (role: EstimateRole | null) => {
  editing.value = role
  modalOpen.value = true
}
const onSave = async (payload: EstimateRolePayload) => {
  try {
    if (editing.value) await scopingStore.patchRole(editing.value.id, payload)
    else await scopingStore.addRole(payload)
    success(t(editing.value ? 'scoping.rates.updated' : 'scoping.rates.added'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
</script>
