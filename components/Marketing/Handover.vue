<template>
  <!-- What became of the Potential Customers Marketing handed over: how many
  were won, are still open or were turned down and why, then the newest ones.
  Loads itself, for the picked period. -->
  <section data-cy="marketing-handover">
    <DashboardSectionHeader :title="t('marketing.handover.title')" />
    <CrmStatusPill v-model="days" class="mb-3" :options="dayOptions" :aria-label="t('marketing.handover.period')" data-cy="handover-days" />

    <div v-if="summary && summary.handed_over === 0" class="flex items-center gap-1.5 rounded-lg border border-(--color-light-gray-2) bg-white px-4 py-2.5 text-sm text-(--color-gray)" data-cy="handover-empty">
      <UIcon name="material-symbols:swap-horiz" class="size-4" aria-hidden="true" />{{ t('marketing.handover.empty') }}
    </div>
    <template v-else>
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="handover-tiles">
        <CrmStatCard v-for="tile in tiles" :key="tile.key" :label="t(`marketing.handover.${tile.key}`)" :icon="tile.icon" icon-class="text-(--color-dark-gray)" :hint-class="tile.warn ? 'text-(--color-danger-text)' : undefined" reserve-hint-space>
          <span :data-cy="`handover-${tile.key}`">{{ tile.value }}</span>
          <template #hint>{{ tile.hint }}</template>
        </CrmStatCard>
      </div>

      <div v-if="summary" class="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <MarketingPanel :title="t('marketing.handover.reasons')">
          <p v-if="reasons.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.handover.reasonsNone') }}</p>
          <div v-else class="flex flex-col gap-2.5" data-cy="handover-reasons">
            <MarketingBarRow v-for="row in reasons" :key="row.label" :label="row.label" :value="row.count" :max="reasons[0]!.count">{{ row.count }}</MarketingBarRow>
          </div>
        </MarketingPanel>
        <MarketingPanel :title="t('marketing.handover.recent')">
          <ul class="divide-y divide-(--color-light-gray-2)" data-cy="handover-recent">
            <li v-for="row in visible" :key="row.lead_id" class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
              <span class="min-w-0">
                <NuxtLink :to="row.deal_id ? `/crm/deals/${row.deal_id}` : `/crm/leads/${row.lead_id}`" class="text-(--color-primary) hover:underline">{{ recordName(row.name) }}</NuxtLink>
                <span v-if="row.company_name" class="text-(--color-dark-gray)"> · {{ row.company_name }}</span>
                <span class="block text-xs text-(--color-gray)">{{ detailOf(row) }}</span>
              </span>
              <UBadge size="sm" variant="subtle" :color="RESULT_COLORS[row.result]" class="shrink-0">{{ t(`marketing.handover.result.${row.result}`) }}</UBadge>
            </li>
          </ul>
          <UButton
            v-if="hiddenCount > 0"
            class="mt-2 p-0"
            variant="link"
            size="sm"
            :label="expanded ? t('marketing.common.showLess') : t('marketing.common.showMore', { count: hiddenCount })"
            :aria-expanded="expanded"
            @click="toggle"
          />
        </MarketingPanel>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { lostReasonLabel } from '~/constants/mockData'

const PERIODS = ['30', '90', '365'] as const
const RESULT_COLORS: Record<HandoverResult, 'info' | 'success' | 'neutral'> = {
  open: 'info',
  won: 'success',
  turned_down: 'neutral',
}
// The first few newest; the API sends up to 20.
const SHOWN = 5

const { t } = useI18n()
const { currency, toDateInputValue } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const { recordName } = useRecordName()
const { shortDay } = useMarketingLabels()
const { reasonLabel: leadReasonLabel } = useLeadDisqualifyReasons()
const teamMembersStore = useTeamMembersStore()
const salesStore = useMarketingSalesStore()

const days = ref<string>('90')
const dayOptions = computed<Select[]>(() => PERIODS.map(value => ({ value, label: t('marketing.handover.days', { days: value }) })))

const summary = ref<MarketingHandover | null>(null)
provideStatCardLoading(computed(() => !summary.value))
// Only the latest answer counts.
let seq = 0
const load = async () => {
  const current = ++seq
  try {
    const answer = await salesStore.fetchHandover(Number(days.value))
    if (current === seq) summary.value = answer
  } catch (err) {
    if (current === seq) notifyApiError(err, load)
  }
}
watch(days, load, { immediate: true })
onMounted(() => {
  if (teamMembersStore.items.length === 0) teamMembersStore.fetchAll().catch(notifyApiError)
})

const tiles = computed(() => {
  const data = summary.value
  const share = (part: number) => (data?.handed_over ? t('marketing.handover.share', { percent: Math.round((part / data.handed_over) * 100) }) : '')
  return [
    { key: 'handedOver', icon: 'material-symbols:swap-horiz', value: data?.handed_over ?? 0, hint: '' },
    { key: 'won', icon: 'material-symbols:trophy-outline', value: data?.won ?? 0, hint: data?.won ? currency(data.won_value) : '' },
    { key: 'open', icon: 'material-symbols:pending-outline', value: data?.open ?? 0, hint: data?.unassigned ? t('marketing.handover.unassigned', { count: data.unassigned }, data.unassigned) : share(data?.open ?? 0), warn: !!data?.unassigned },
    { key: 'turnedDown', icon: 'material-symbols:block', value: data?.turned_down ?? 0, hint: share(data?.turned_down ?? 0) },
  ]
})

const reasonText = (source: 'lead' | 'deal', reason: string) => {
  if (!reason) return t('marketing.handover.noReason')
  return source === 'deal' ? lostReasonLabel(reason) : leadReasonLabel(reason)
}
// The Lead and Deal lists share some reasons: one row per wording.
const reasons = computed(() => {
  const byLabel = new Map<string, number>()
  for (const row of summary.value?.reasons ?? []) {
    const label = reasonText(row.source, row.reason)
    byLabel.set(label, (byLabel.get(label) ?? 0) + row.count)
  }
  return [...byLabel].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count)
})

const { visible, hiddenCount, expanded, toggle } = useShowMore(() => summary.value?.recent ?? [], SHOWN)
const detailOf = (row: HandoverLead) => [
  shortDay(toDateInputValue(new Date(row.handed_over_at))),
  row.assigned_to ? teamMembersStore.nameOrBlank(row.assigned_to) || `#${row.assigned_to}` : t('marketing.handover.noOwner'),
  row.result === 'turned_down' ? reasonText(row.deal_id ? 'deal' : 'lead', row.reason) : row.stage,
  ...(row.value ? [currency(row.value)] : []),
].join(' · ')
</script>
