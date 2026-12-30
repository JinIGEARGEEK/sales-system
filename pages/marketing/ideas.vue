<template>
  <CrmListPage page-key="marketing-ideas" :title="t('marketing.ideas.heading')" :description="t('marketing.ideas.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs>
      <MarketingSectionTabs />
      <CrmStatusPill v-model="tab" class="mb-4" :options="tabItems" :aria-label="t('marketing.ideas.show')" data-cy="ideas-tabs" />
    </template>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="min-w-0">
        <div v-if="loading" class="flex flex-col gap-3"><USkeleton v-for="n in 4" :key="n" class="h-28 w-full rounded-lg" /></div>
        <TableEmpty
          v-else-if="shown.length === 0"
          icon="material-symbols:lightbulb-outline"
          :title="t(`marketing.ideas.empty.${tab}`)"
          :description="tab === 'new' ? t('marketing.ideas.emptyHint') : undefined"
          :action-label="tab === 'new' ? t('marketing.content.addIdea') : undefined"
          @action="dialogs?.openAdd()"
        />
        <ul v-else class="flex flex-col gap-3" data-cy="ideas-list">
          <li v-for="card in shown" :key="card.id" class="flex flex-col gap-2 rounded-lg border border-(--color-card-border) bg-white p-4" :data-cy="`idea-${card.id}`">
            <button type="button" class="cursor-pointer self-start rounded text-left text-sm font-medium break-words hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)" @click="dialogs?.openCard(card)">{{ card.title }}</button>
            <p v-if="card.hot_reason || card.note" class="line-clamp-2 text-sm text-(--color-dark-gray)">{{ card.hot_reason || card.note }}</p>
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <MarketingContentChips :card="card" />
              <MarketingRequestedBy v-if="card.requested_by" :card="card" />
              <span v-else class="text-xs text-(--color-gray)">{{ t('marketing.ideas.from', { source: sourceLabel(card.source) }) }}</span>
            </div>
            <div class="flex flex-wrap gap-2">
              <template v-if="card.stage === 'idea'">
                <UButton size="sm" class="rounded-full" icon="material-symbols:check" :label="t('marketing.content.next.approve')" :loading="busy === `${card.id}-approve`" :disabled="!!busy" :data-cy="`idea-approve-${card.id}`" @click="run(card, 'approve')" />
                <UButton size="sm" color="neutral" variant="outline" class="rounded-full" :label="t(card.idea_status === 'new' ? 'marketing.ideas.consider' : 'marketing.ideas.backToNew')" :loading="busy === `${card.id}-status`" :disabled="!!busy" :data-cy="`idea-consider-${card.id}`" @click="run(card, 'status')" />
                <UButton size="sm" color="neutral" variant="ghost" class="rounded-full" :label="t('marketing.card.drop')" :loading="busy === `${card.id}-drop`" :disabled="!!busy" :data-cy="`idea-drop-${card.id}`" @click="run(card, 'drop')" />
              </template>
              <UButton v-else size="sm" color="neutral" variant="outline" class="rounded-full" icon="material-symbols:undo" :label="t('marketing.content.next.restore')" :loading="busy === `${card.id}-restore`" :disabled="!!busy" :data-cy="`idea-restore-${card.id}`" @click="run(card, 'restore')" />
            </div>
          </li>
        </ul>
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <MarketingActionCard
          v-if="topIdea"
          :label="t('marketing.ideas.topIdea')"
          :title="topIdea.title"
          :body="topIdea.hot_reason"
          :action-label="t('marketing.ideas.openTop')"
          @action="topIdea && dialogs?.openCard(topIdea)"
        />
        <MarketingPanel :title="t('marketing.ideas.bySource')" :hint="t('marketing.ideas.bySourceHint')">
          <p v-if="sources.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.ideas.noSources') }}</p>
          <div v-else class="flex flex-col gap-2.5">
            <MarketingBarRow v-for="row in sources" :key="row.source" :label="sourceLabel(row.source)" :value="row.count" :max="sources[0]!.count">{{ row.count }}</MarketingBarRow>
          </div>
        </MarketingPanel>
      </div>
    </div>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// Every idea, not only the first few the board shows: approve it (it moves to
// Script with a template to fill in), think it over, or drop it.
const { t } = useI18n()
useHead({ title: t('marketing.ideas.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { notifyApiError } = useApiErrorNotifier()
const contentStore = useMarketingContentStore()
const teamMembersStore = useTeamMembersStore()
const { sourceLabel } = useMarketingLabels()
const { approveIdea, moveTo, setIdeaStatus } = useContentActions()
const dialogs = useTemplateRef('dialogs')

const TABS = ['new', 'considering', 'dropped'] as const
type IdeaTab = typeof TABS[number]
const picked = useQuerySyncedRef<IdeaTab>('tab', 'new', 0, TABS)
const tab = computed<string>({ get: () => picked.value, set: (value) => { picked.value = value as IdeaTab } })

const inTab = (card: ContentCard, value: IdeaTab) => (value === 'dropped' ? card.stage === 'dropped' : card.stage === 'idea' && card.idea_status === value)
const tabItems = computed<Select[]>(() => TABS.map(value => ({ value, label: `${t(`marketing.ideas.tabs.${value}`)} (${contentStore.items.filter(card => inTab(card, value)).length})` })))
// Ideas with a reason to do them first, then the oldest due.
const byWorth = (a: ContentCard, b: ContentCard) => Number(!!b.hot_reason) - Number(!!a.hot_reason)
const shown = computed(() => sortContentCards(contentStore.items.filter(card => inTab(card, picked.value)), 'idea').sort(byWorth))
const topIdea = computed(() => sortContentCards(contentStore.items.filter(card => card.stage === 'idea' && !!card.hot_reason), 'idea')[0] ?? null)
const sources = computed(() => CONTENT_SOURCES
  .map(source => ({ source, count: contentStore.items.filter(card => card.stage === 'idea' && card.source === source).length }))
  .filter(row => row.count > 0)
  .sort((a, b) => b.count - a.count))

const loading = ref(true)
const load = async () => {
  try {
    contentStore.items = await contentStore.fetchAll({ stage: 'idea,dropped' })
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(() => {
  teamMembersStore.fetchAll().catch(notifyApiError)
  load()
})

const busy = ref('')
const run = async (card: ContentCard, action: 'approve' | 'status' | 'drop' | 'restore') => {
  if (busy.value) return
  busy.value = `${card.id}-${action}`
  try {
    if (action === 'approve') await approveIdea(card)
    else if (action === 'status') await setIdeaStatus(card, card.idea_status === 'new' ? 'considering' : 'new')
    else await moveTo(card, action === 'drop' ? 'dropped' : 'idea')
  } finally {
    busy.value = ''
  }
}

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'add', label: t('marketing.content.addIdea'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'idea-add', onSelect: () => dialogs.value?.openAdd() },
])
</script>
