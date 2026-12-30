<template>
  <!-- One ad campaign's monthly spend: the recorded months (each removable)
  and a month + amount row that sets a month (a month already listed gets
  its amount replaced, PUT /ad-campaigns/:id/spend is an upsert). -->
  <UModal
    :open="open"
    :title="t('crm.adCampaigns.spend.title', { name: campaign?.name ?? '' })"
    :description="t('crm.adCampaigns.spend.description')"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="flex flex-col gap-4" data-cy="ad-spend-modal">
        <div class="grid grid-cols-2 gap-3 rounded-lg bg-(--color-light-gray-1) p-3 text-sm">
          <div>
            <p class="text-xs text-(--color-gray)">{{ t('crm.adCampaigns.spend.total') }}</p>
            <p class="font-medium" data-cy="ad-spend-total">{{ currency(totalSpend) }}</p>
          </div>
          <div>
            <p class="text-xs text-(--color-gray)">{{ t('crm.adCampaigns.spend.budget') }}</p>
            <p class="font-medium">{{ budget === null ? t('crm.adCampaigns.spend.noBudget') : currency(budget) }}</p>
            <p
              v-if="budget !== null"
              class="text-xs"
              :class="totalSpend > budget ? 'text-(--color-danger-text)' : 'text-(--color-gray)'"
              data-cy="ad-spend-budget-state"
            >
              {{ totalSpend > budget
                ? t('crm.adCampaigns.spend.overBudget', { amount: currency(roundSatang(totalSpend - budget)) })
                : t('crm.adCampaigns.spend.remaining', { amount: currency(roundSatang(budget - totalSpend)) }) }}
            </p>
          </div>
        </div>

        <Form class="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" @submit="onAdd">
          <InputSelect
            v-model="newMonth"
            :options="monthOptions"
            :label="t('crm.adCampaigns.spend.month')"
            name="month"
            rules="required"
            data-cy="ad-spend-month"
          />
          <InputText
            :model-value="newAmount ?? undefined"
            thousands
            :decimals="2"
            :label="t('crm.adCampaigns.spend.amount')"
            name="amount"
            rules="required"
            data-cy="ad-spend-amount"
            @update:model-value="newAmount = typeof $event === 'number' ? $event : null"
          />
          <!-- What the platform reports for the month: optional, for the
          Marketing ads page's reach figures. -->
          <div class="order-last grid grid-cols-1 gap-3 sm:col-span-3 sm:grid-cols-3">
            <InputText
              v-for="key in AD_DELIVERY_COLUMNS"
              :key="key"
              :model-value="newDelivery[key] ?? undefined"
              thousands
              :label="t(`crm.adCampaigns.delivery.${key}`)"
              :placeholder="t('crm.adCampaigns.delivery.optional')"
              :name="key"
              :data-cy="`ad-spend-${key}`"
              @update:model-value="newDelivery[key] = typeof $event === 'number' ? $event : null"
            />
          </div>
          <ButtonPrimary
            :label="t('crm.adCampaigns.spend.save')"
            icon="material-symbols:save-outline"
            type="submit"
            :loading="saving"
            data-cy="ad-spend-save"
          />
        </Form>

        <USkeleton v-if="loadingSpend && months.length === 0" class="h-16 w-full" />
        <p v-else-if="months.length === 0" class="text-sm text-(--color-gray)" data-cy="ad-spend-empty">
          {{ t('crm.adCampaigns.spend.empty') }}
        </p>
        <ul v-else class="divide-y divide-(--color-light-gray-2) rounded-lg ring-1 ring-(--color-light-gray-2)" data-cy="ad-spend-list">
          <li v-for="row in months" :key="row.month" class="flex items-center justify-between gap-3 px-3 py-2 text-sm" :data-cy="`ad-spend-row-${row.month}`">
            <span class="min-w-0">
              {{ monthLabel(row.month) }}
              <span v-if="deliveryText(row)" class="block text-xs text-(--color-gray)">{{ deliveryText(row) }}</span>
            </span>
            <span class="flex items-center gap-2">
              <span class="font-medium">{{ currency(row.amount) }}</span>
              <UButton
                icon="material-symbols:delete-outline"
                variant="ghost"
                color="neutral"
                size="sm"
                :aria-label="t('crm.adCampaigns.spend.remove', { month: monthLabel(row.month) })"
                :loading="removing === row.month"
                :data-cy="`ad-spend-remove-${row.month}`"
                @click="onRemove(row.month)"
              />
            </span>
          </li>
        </ul>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end">
        <ButtonPrimary :label="t('crm.adCampaigns.spend.close')" cancel @click="emit('update:open', false)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import dayjs from 'dayjs'
import { useI18n } from 'vue-i18n'

const { t, locale } = useI18n()
const { currency, numberFormat, toDateInputValue } = useFormatter()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const adCampaignsStore = useAdCampaignsStore()

const props = defineProps<{
  open: boolean
  campaign: AdCampaign | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

// The store's copy, so a save/remove shows at once.
const current = computed(() => (props.campaign ? adCampaignsStore.items.find(c => c.id === props.campaign!.id) ?? props.campaign : null))
const months = computed(() => [...(current.value?.spend ?? [])].sort((a, b) => b.month.localeCompare(a.month)))
const totalSpend = computed(() => current.value?.total_spend ?? 0)
const budget = computed(() => current.value?.budget ?? null)

const thisMonth = () => toDateInputValue(new Date()).slice(0, 7)
const newMonth = ref(thisMonth())
const newAmount = ref<number | null>(null)
const emptyDelivery = (): Record<AdDeliveryKey, number | null> => ({ impressions: null, reach: null, clicks: null })
const newDelivery = ref(emptyDelivery())
// "Impressions 12,000 · Clicks 300"; '' when none was recorded.
const deliveryText = (row: AdSpend) => AD_DELIVERY_COLUMNS
  .filter(key => typeof row[key] === 'number')
  .map(key => `${t(`crm.adCampaigns.delivery.${key}`)} ${numberFormat(row[key]!)}`)
  .join(' · ')

const monthLabel = (month: string) => dayjs(`${month}-01`).locale(locale.value === 'th' ? 'th' : 'en').format('MMM BBBB')

// The last two years and next month, plus any recorded month outside that.
const monthOptions = computed<Select[]>(() => {
  const start = dayjs(`${thisMonth()}-01`)
  const values = new Set<string>()
  for (let offset = 1; offset >= -24; offset--) values.add(start.add(offset, 'month').format('YYYY-MM'))
  months.value.forEach(row => values.add(row.month))
  return [...values].sort((a, b) => b.localeCompare(a)).map(value => ({ label: monthLabel(value), value }))
})

const loadingSpend = ref(false)
watch(() => props.open, (open) => {
  if (!open || !props.campaign) return
  newMonth.value = thisMonth()
  newAmount.value = null
  newDelivery.value = emptyDelivery()
  loadingSpend.value = true
  adCampaignsStore.fetchOne(props.campaign.id).catch(notifyApiError).finally(() => { loadingSpend.value = false })
})

// A month already listed starts from its amount, so it reads as an edit; the
// counts always follow the month, or one month's would be saved on another.
watch([newMonth, months], ([month], [previousMonth]) => {
  const existing = months.value.find(row => row.month === month)
  if (existing && (month !== previousMonth || newAmount.value === null)) newAmount.value = existing.amount
  newDelivery.value = { impressions: existing?.impressions ?? null, reach: existing?.reach ?? null, clicks: existing?.clicks ?? null }
})

const saving = ref(false)
const onAdd = async () => {
  if (!props.campaign || saving.value || typeof newAmount.value !== 'number') return
  saving.value = true
  try {
    await adCampaignsStore.setSpend(props.campaign.id, newMonth.value, newAmount.value, newDelivery.value)
    success(t('crm.adCampaigns.spend.saveSuccess'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    saving.value = false
  }
}

const removing = ref<string | null>(null)
const onRemove = async (month: string) => {
  if (!props.campaign || removing.value) return
  removing.value = month
  try {
    await adCampaignsStore.removeSpend(props.campaign.id, month)
    success(t('crm.adCampaigns.spend.removeSuccess'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    removing.value = null
  }
}
</script>
