<template>
  <!-- A Deal's man-day estimate: parts of the product, days per role, a
  buffer, and the price they add up to. "Create quote" turns each part into a
  quote line (pages/crm/quotes/create.vue ?from=estimate). -->
  <ContainerTemplate data-cy="estimate">
    <div class="mb-4">
      <CardTitle>{{ t('scoping.estimate.title') }}</CardTitle>
      <p class="text-xs text-(--color-gray)">{{ t('scoping.estimate.hint') }}</p>
    </div>

    <div v-if="loading" class="flex flex-col gap-3" data-cy="estimate-loading">
      <USkeleton v-for="n in 2" :key="n" class="h-28 w-full rounded-lg" />
    </div>
    <TableEmpty v-else-if="failed" icon="material-symbols:cloud-off-outline" :title="t('global.genericError')" :action-label="t('global.retry')" data-cy-suffix="-estimate" @action="load" />
    <TableEmpty
      v-else-if="roles.length === 0"
      icon="material-symbols:calculate-outline"
      :title="t('scoping.estimate.noRoles')"
      :description="t(isAdmin ? 'scoping.estimate.noRolesAdmin' : 'scoping.estimate.noRolesOther')"
      :action-label="isAdmin ? t('scoping.estimate.setRates') : undefined"
      data-cy-suffix="-estimate-roles"
      @action="navigateTo('/admin/pipeline-config?tab=estimateRates')"
    />
    <Form v-else @submit="onSave">
      <UAlert
        v-if="ratesChanged && canEdit"
        class="mb-3"
        color="info"
        variant="subtle"
        icon="material-symbols:info-outline"
        :title="t(refreshRates ? 'scoping.estimate.newRatesOn' : 'scoping.estimate.ratesChanged')"
        :actions="refreshRates ? [] : [{ label: t('scoping.estimate.useNewRates'), variant: 'outline', color: 'info', onClick: () => { refreshRates = true } }]"
        data-cy="estimate-rates-changed"
      />

      <fieldset :disabled="!canEdit" class="m-0 min-w-0 border-0 p-0">
        <div v-if="modules.length === 0" class="flex flex-col items-start gap-3 rounded-lg border border-dashed border-(--color-light-gray-2) p-4">
          <p class="text-sm text-(--color-gray)">{{ t('scoping.estimate.empty') }}</p>
          <ButtonPrimary
            v-if="canEdit && features.length > 0"
            :label="t('scoping.estimate.fromFeatures')"
            icon="material-symbols:playlist-add"
            outline
            small
            fit-content
            data-cy="estimate-from-features"
            @click="startFromFeatures"
          />
        </div>
        <ul v-else class="flex flex-col gap-3">
          <li v-for="(module, index) in modules" :key="module.key" class="rounded-lg border border-(--color-light-gray-2) p-3" :data-cy="`estimate-module-${index}`">
            <div class="flex items-end gap-2">
              <InputText
                v-model="module.name"
                class="min-w-0 flex-1"
                :label="t('scoping.estimate.moduleName', { number: index + 1 })"
                :placeholder="t('scoping.estimate.moduleNamePlaceholder')"
                :name="`module-name-${module.key}`"
                :rules="`required|max:${SCOPING_LIMITS.estimate_name}`"
                :data-cy="`estimate-module-name-${index}`"
              />
              <span class="shrink-0 pb-2 text-sm tabular-nums" :data-cy="`estimate-module-price-${index}`">{{ currency(totals.modulePrices[index] ?? 0) }}</span>
              <UButton
                v-if="canEdit"
                class="mb-0.5"
                icon="material-symbols:close"
                color="error"
                variant="ghost"
                size="sm"
                :aria-label="t('scoping.estimate.removeModule', { name: module.name || t('scoping.estimate.moduleName', { number: index + 1 }) })"
                :data-cy="`estimate-module-remove-${index}`"
                @click="() => { modules.splice(index, 1) }"
              />
            </div>
            <div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              <InputText
                v-for="role in roles"
                :key="role.role_id"
                v-model="module.days[role.role_id]"
                type="number"
                inputmode="decimal"
                size="sm"
                :label="t('scoping.estimate.daysOf', { role: role.name })"
                :name="`module-days-${module.key}-${role.role_id}`"
                :rules="`min_value:0|max_value:${SCOPING_LIMITS.estimate_days}`"
                :data-cy="`estimate-days-${index}-${role.role_id}`"
              />
            </div>
            <InputTextarea
              v-model="module.notes"
              class="mt-2"
              :label="t('scoping.estimate.notes')"
              :placeholder="t('scoping.estimate.notesPlaceholder')"
              :name="`module-notes-${module.key}`"
              rows="1"
              autoresize
              maxrows="6"
              :rules="`max:${SCOPING_LIMITS.estimate_notes}`"
            />
          </li>
        </ul>
        <ButtonPrimary
          v-if="canEdit && modules.length < SCOPING_LIMITS.estimate_modules"
          class="mt-3"
          :label="t('scoping.estimate.addModule')"
          icon="material-symbols:add"
          outline
          small
          fit-content
          data-cy="estimate-add-module"
          @click="addModule()"
        />

        <div class="mt-4 grid grid-cols-1 gap-4 border-t border-(--color-light-gray-2) pt-4 sm:grid-cols-2">
          <div>
            <InputText
              v-model="buffer"
              type="number"
              inputmode="decimal"
              :label="t('scoping.estimate.buffer')"
              name="buffer_percent"
              :rules="`min_value:0|max_value:${SCOPING_LIMITS.estimate_buffer}`"
              data-cy="estimate-buffer"
            />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('scoping.estimate.bufferHint') }}</p>
          </div>
          <dl class="flex flex-col gap-1 text-sm">
            <div class="flex justify-between gap-3"><dt class="text-(--color-gray)">{{ t('scoping.estimate.days') }}</dt><dd class="tabular-nums" data-cy="estimate-days">{{ totals.days }}</dd></div>
            <div class="flex justify-between gap-3 text-base font-medium"><dt>{{ t('scoping.estimate.price') }}</dt><dd class="tabular-nums" data-cy="estimate-price">{{ currency(totals.price) }}</dd></div>
          </dl>
        </div>
        <CrmMarginCard v-if="totals.price > 0" class="mt-3" :cost="totals.cost" :rows="marginRows" />
      </fieldset>

      <FormSaveBar v-if="canEdit" :dirty="dirty" :loading="saving" :save-label="t('scoping.estimate.save')" save-data-cy="estimate-save" @discard="hydrate">
        <ButtonPrimary
          v-if="totals.price > 0"
          :label="t(dirty ? 'scoping.estimate.saveAndQuote' : 'scoping.estimate.createQuote')"
          icon="material-symbols:request-quote-outline"
          type="submit"
          outline
          fit-content
          :disabled="saving"
          data-cy="estimate-create-quote"
          @click="quoteAfterSave = true"
        />
      </FormSaveBar>
    </Form>
  </ContainerTemplate>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ dealId: number, canEdit: boolean, brief: ProjectBrief | null }>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { currency } = useFormatter()
const { hasRole } = useRole()
const isAdmin = computed(() => hasRole('Admin'))
const scopingStore = useScopingStore()
const quotesStore = useQuotesStore()

interface ModuleRow {
  key: number
  name: string
  notes: string
  // Days by role id, as typed ('' = none).
  days: Record<number, number | string>
}
const estimate = ref<Estimate | null>(null)
const modules = ref<ModuleRow[]>([])
const buffer = ref<number | string>(0)
const refreshRates = ref(false)
let nextKey = 0

const { dirty, markClean } = useUnsavedChangesGuard(() => [modules.value.map(({ key: _key, ...row }) => row), buffer.value, refreshRates.value])
const hydrate = () => {
  modules.value = (estimate.value?.modules ?? []).map(module => ({
    key: nextKey++,
    name: module.name,
    notes: module.notes,
    days: Object.fromEntries(module.efforts.map(effort => [effort.role_id, effort.days])),
  }))
  buffer.value = estimate.value?.buffer_percent ?? 0
  refreshRates.value = false
  markClean()
}

// The rates this estimate is priced with: its own for the roles it already
// has (unless refreshed), the rate card's for the others. The same choice
// the API makes on save (ratesFor).
const roles = computed<EstimateRate[]>(() => {
  const own = estimate.value?.rates ?? []
  const card = scopingStore.roles.map(({ id, ...role }) => ({ role_id: id, ...role }))
  const listed = card.filter(role => role.is_active || own.some(rate => rate.role_id === role.role_id))
  const gone = own.filter(rate => !card.some(role => role.role_id === rate.role_id))
  return [...listed, ...gone].map((role) => {
    const kept = refreshRates.value ? undefined : own.find(rate => rate.role_id === role.role_id)
    const { role_id, name, day_rate, day_cost } = kept ?? role
    return { role_id, name, day_rate, day_cost }
  })
})
const ratesChanged = computed(() => (estimate.value?.rates ?? []).some((rate) => {
  const now = scopingStore.roles.find(role => role.id === rate.role_id)
  return !!now && (now.day_rate !== rate.day_rate || now.day_cost !== rate.day_cost)
}))

const typedModules = computed<EstimateModule[]>(() => modules.value.map(module => ({
  name: module.name.trim(),
  notes: module.notes.trim(),
  efforts: roles.value
    .map(role => ({ role_id: role.role_id, days: Number(module.days[role.role_id]) || 0 }))
    .filter(effort => effort.days > 0),
})))
const totals = computed(() => estimateTotals(typedModules.value, roles.value, Number(buffer.value)))

// The estimate's own margin, and the newest quote's once its discounts are in.
const latestQuote = computed(() => quotesStore.forDeal(props.dealId)
  .filter(quote => quote.items.length > 0 && quote.status !== 'rejected')
  .sort((a, b) => b.id - a.id)[0])
const marginRows = computed(() => [
  { key: 'estimate', label: t('scoping.margin.ofEstimate'), revenue: totals.value.price },
  ...(latestQuote.value
    ? [{ key: 'quote', label: t('scoping.margin.ofQuote', { number: latestQuote.value.number ?? '' }), revenue: quoteTotalsOf(latestQuote.value).taxableAmount }]
    : []),
])

const addModule = (name = '') => modules.value.push({ key: nextKey++, name, notes: '', days: {} })
const features = computed(() => linesOf(props.brief?.features ?? '').slice(0, SCOPING_LIMITS.estimate_modules))
const startFromFeatures = () => features.value.forEach(feature => addModule(feature.slice(0, SCOPING_LIMITS.estimate_name)))

const loading = ref(true)
const failed = ref(false)
const load = async () => {
  loading.value = true
  failed.value = false
  try {
    const [loaded] = await Promise.all([scopingStore.fetchEstimate(props.dealId), scopingStore.fetchRoles()])
    estimate.value = loaded
    hydrate()
  } catch (err) {
    failed.value = true
    notifyApiError(err)
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  load()
  quotesStore.fetchForDeal(props.dealId).catch(notifyApiError)
})

// Both buttons submit the form, so a wrong number stops either; this says
// which one it was.
const quoteAfterSave = ref(false)
const { loading: saving, guard } = useSubmitGuard()
const onSave = guard(async () => {
  const toQuote = quoteAfterSave.value
  quoteAfterSave.value = false
  if (dirty.value || !toQuote) {
    try {
      estimate.value = await scopingStore.saveEstimate(props.dealId, {
        modules: typedModules.value,
        buffer_percent: Number(buffer.value) || 0,
        refresh_rates: refreshRates.value,
      })
      hydrate()
      success(t('scoping.estimate.saved'))
    } catch (err) {
      notifyApiError(err)
      return
    }
  }
  if (toQuote) await navigateTo(`/crm/quotes/create?deal_id=${props.dealId}&from=estimate`)
})
</script>
