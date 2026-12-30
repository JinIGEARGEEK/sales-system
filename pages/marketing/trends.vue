<template>
  <CrmListPage page-key="marketing-trends" :title="t('marketing.trends.heading')" :description="t('marketing.trends.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>
    <CrmStatusPill v-model="decision" class="mb-4" :options="decisionOptions" :aria-label="t('marketing.trends.filter')" data-cy="trend-filter" />

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0">
        <div v-if="loading" class="flex flex-col gap-3"><USkeleton v-for="n in 4" :key="n" class="h-28 w-full rounded-lg" /></div>
        <TableEmpty
          v-else-if="shown.length === 0"
          icon="material-symbols:trending-up"
          :title="t('marketing.trends.emptyTitle')"
          :description="t('marketing.trends.emptyDescription')"
          :action-label="t('marketing.trends.add')"
          :filtered="decision !== 'all' && researchStore.trends.length > 0"
          @action="openEdit(null)"
          @clear-filters="() => { decision = 'all' }"
        />
        <ul v-else class="flex flex-col gap-3" data-cy="trends-list">
          <li v-for="trend in shown" :key="trend.id" class="flex flex-col gap-2 rounded-lg border border-(--color-card-border) bg-white p-4" :class="{ 'opacity-70': trend.decision === 'skip' }" :data-cy="`trend-${trend.id}`">
            <div class="flex items-start justify-between gap-2">
              <p class="min-w-0 text-sm font-medium break-words">{{ trend.title }}</p>
              <UDropdownMenu :items="menuOf(trend)" :content="{ align: 'end' }">
                <UButton size="xs" color="neutral" variant="ghost" icon="material-symbols:more-vert" :aria-label="t('marketing.trends.menu', { title: trend.title })" :data-cy="`trend-menu-${trend.id}`" />
              </UDropdownMenu>
            </div>
            <p v-if="trend.note" class="line-clamp-3 text-sm whitespace-pre-line text-(--color-dark-gray)">{{ trend.note }}</p>
            <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-gray)">
              <UBadge v-if="trend.category" color="neutral" variant="subtle" size="sm">{{ trend.category }}</UBadge>
              <span>{{ dateFormat(trend.spotted_on) }}</span>
              <a v-if="trend.source_url" :href="trend.source_url" target="_blank" rel="noopener noreferrer" class="text-(--color-primary) underline">{{ trend.source_name || t('marketing.trends.openSource') }}</a>
              <span v-else-if="trend.source_name">{{ trend.source_name }}</span>
            </p>
            <div class="flex flex-wrap items-center gap-2">
              <div class="flex gap-1" role="group" :aria-label="t('marketing.trends.decide')">
                <UButton v-for="value in (['use', 'skip'] as const)" :key="value" size="sm" color="neutral" :variant="trend.decision === value ? 'solid' : 'outline'" :label="t(`marketing.trends.decisions.${value}`)" :aria-pressed="trend.decision === value" :disabled="busyId === trend.id" :data-cy="`trend-${value}-${trend.id}`" @click="decide(trend, value)" />
              </div>
              <UButton v-if="trend.content_card_id" size="sm" color="neutral" variant="link" icon="material-symbols:check" :label="t('marketing.trends.ideaMade')" :to="{ path: '/marketing/content', query: { card: trend.content_card_id } }" />
              <UButton v-else-if="trend.decision !== 'skip'" size="sm" variant="outline" class="rounded-full" icon="material-symbols:lightbulb-outline" :label="t('marketing.trends.makeIdea')" :data-cy="`trend-idea-${trend.id}`" @click="makeIdea(trend)" />
            </div>
          </li>
        </ul>
      </div>

      <MarketingPanel class="self-start" :title="t('marketing.trends.byCategory')" :hint="t('marketing.trends.byCategoryHint')">
        <p v-if="categories.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.trends.noCategories') }}</p>
        <div v-else class="flex flex-col gap-2.5">
          <MarketingBarRow v-for="row in categories" :key="row.name" :label="row.name" :value="row.count" :max="categories[0]!.count">{{ row.count }}</MarketingBarRow>
        </div>
      </MarketingPanel>
    </div>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" @created="load" />
      <MarketingTrendModal v-model:open="modalOpen" :trend="editing" @submit="onSave" />
      <CrmConfirmDeleteModal v-model:open="deleteOpen" :name="deleteTarget?.title" @confirm="onDelete" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

const { t } = useI18n()
useHead({ title: t('marketing.trends.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { dateFormat } = useFormatter()
const researchStore = useMarketingResearchStore()
const dialogs = useTemplateRef('dialogs')

const decision = useQuerySyncedRef<TrendDecision | 'all'>('decision', 'all', 0, ['all', ...TREND_DECISIONS])
const decisionOptions = computed<Select[]>(() => (['all', ...TREND_DECISIONS] as const).map((value) => {
  const total = value === 'all' ? researchStore.trends.length : researchStore.trends.filter(trend => trend.decision === value).length
  return { value, label: `${t(`marketing.trends.decisions.${value}`)} (${total})` }
}))
const shown = computed(() => researchStore.trends
  .filter(trend => decision.value === 'all' || trend.decision === decision.value)
  .sort((a, b) => b.spotted_on.localeCompare(a.spotted_on) || b.id - a.id))
const categories = computed(() => {
  const counts = new Map<string, number>()
  for (const trend of researchStore.trends) if (trend.category) counts.set(trend.category, (counts.get(trend.category) ?? 0) + 1)
  return [...counts].map(([name, total]) => ({ name, count: total })).sort((a, b) => b.count - a.count).slice(0, 8)
})

const loading = ref(true)
const load = async () => {
  try {
    researchStore.trends = await researchStore.fetchTrends()
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(load)

// A second click on the chosen one takes the decision back.
const busyId = ref<number | null>(null)
const decide = async (trend: MarketingTrend, value: 'use' | 'skip') => {
  busyId.value = trend.id
  try {
    await researchStore.patchTrend(trend.id, { decision: trend.decision === value ? 'undecided' : value })
  } catch (err) {
    notifyApiError(err)
  } finally {
    busyId.value = null
  }
}
// The API marks the trend used and links the two.
const makeIdea = (trend: MarketingTrend) => dialogs.value?.openAdd({
  source: 'trend',
  trend_id: trend.id,
  title: trend.title.slice(0, CONTENT_LIMITS.max_title_length),
  note: [trend.note, trend.source_url].filter(Boolean).join('\n').slice(0, CONTENT_LIMITS.max_note_length),
})

const modalOpen = ref(false)
const editing = ref<MarketingTrend | null>(null)
const openEdit = (trend: MarketingTrend | null) => {
  editing.value = trend
  modalOpen.value = true
}
const onSave = async (payload: Omit<MarketingTrendPayload, 'decision'>) => {
  try {
    if (editing.value) await researchStore.patchTrend(editing.value.id, payload)
    else await researchStore.addTrend({ ...payload, decision: 'undecided' })
    success(t(editing.value ? 'marketing.trends.updated' : 'marketing.trends.added'))
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<MarketingTrend>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await researchStore.removeTrend(deleteTarget.value.id)
    success(t('marketing.trends.deleted'))
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}
const menuOf = (trend: MarketingTrend): DropdownMenuItem[] => [
  { label: t('marketing.common.edit'), icon: 'material-symbols:edit-outline', onSelect: () => openEdit(trend) },
  { label: t('marketing.common.delete'), icon: 'material-symbols:delete-outline', color: 'error', onSelect: () => requestDelete(trend) },
]

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'add', label: t('marketing.trends.add'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'trend-add', onSelect: () => openEdit(null) },
])
</script>
