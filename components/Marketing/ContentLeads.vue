<template>
  <!-- Which posts brought in Leads and won Deals, from the tracked links and
  the posts picked by hand on a Lead. Loads itself. -->
  <MarketingPanel :title="t('marketing.contentLeads.title')" :hint="t('marketing.contentLeads.hint')">
    <div v-if="rows === null" class="flex flex-col gap-2"><USkeleton v-for="n in 3" :key="n" class="h-9 w-full" /></div>
    <p v-else-if="rows.length === 0" class="text-sm text-(--color-gray)" data-cy="content-leads-empty">{{ t('marketing.contentLeads.empty') }}</p>
    <template v-else>
      <ul class="divide-y divide-(--color-light-gray-2)" data-cy="content-leads">
        <li v-for="row in visible" :key="row.card_id" class="flex items-start justify-between gap-3 py-2 text-sm">
          <NuxtLink :to="{ path: '/marketing/content', query: { card: row.card_id } }" class="line-clamp-2 min-w-0 hover:underline">{{ row.title }}</NuxtLink>
          <span class="shrink-0 text-right">
            <span class="block tabular-nums">{{ t('marketing.contentLeads.leads', { count: row.leads }, row.leads) }}</span>
            <span v-if="row.won_deals" class="block text-xs text-(--color-success-text)">{{ t('marketing.contentLeads.won', { value: currency(row.won_value) }) }}</span>
          </span>
        </li>
      </ul>
      <UButton v-if="hiddenCount > 0" class="mt-2 p-0" variant="link" size="sm" :label="expanded ? t('marketing.common.showLess') : t('marketing.common.showMore', { count: hiddenCount })" :aria-expanded="expanded" @click="toggle" />
    </template>
  </MarketingPanel>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const PERIOD_DAYS = 90
const SHOWN = 5

const { t } = useI18n()
const { currency } = useFormatter()
const { notifyApiError } = useApiErrorNotifier()
const salesStore = useMarketingSalesStore()

const rows = ref<ContentLeadsRow[] | null>(null)
onMounted(async () => {
  try {
    rows.value = await salesStore.fetchContentLeads(PERIOD_DAYS)
  } catch (err) {
    rows.value = []
    notifyApiError(err)
  }
})
const { visible, hiddenCount, expanded, toggle } = useShowMore(() => rows.value ?? [], SHOWN)
</script>
