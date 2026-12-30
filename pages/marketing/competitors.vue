<template>
  <CrmListPage page-key="marketing-competitors" :title="t('marketing.competitors.heading')" :description="t('marketing.competitors.subheading')" :actions="headerActions" :can-access="canAccess">
    <template #tabs><MarketingSectionTabs /></template>
    <div v-if="loading" class="grid grid-cols-2 gap-3 lg:grid-cols-4"><USkeleton v-for="n in 4" :key="n" class="h-24 w-full rounded-lg" /></div>
    <TableEmpty
      v-else-if="competitors.length === 0"
      icon="material-symbols:visibility-outline"
      :title="t('marketing.competitors.emptyTitle')"
      :description="t('marketing.competitors.emptyDescription')"
      :action-label="t('marketing.competitors.add')"
      @action="openEdit(null)"
    />
    <template v-else>
      <ul class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4" data-cy="competitor-tiles">
        <li v-for="competitor in competitors" :key="competitor.id">
          <button
            type="button"
            class="flex h-full w-full cursor-pointer flex-col gap-1 rounded-lg border bg-white p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)"
            :class="competitor.id === selected?.id ? 'border-(--color-primary) ring-1 ring-(--color-primary)' : 'border-(--color-card-border) hover:border-(--color-gray)'"
            :aria-pressed="competitor.id === selected?.id"
            :data-cy="`competitor-${competitor.id}`"
            @click="() => { pickedId = String(competitor.id) }"
          >
            <span class="line-clamp-1 text-sm font-medium">{{ competitor.name }}</span>
            <span class="text-xs text-(--color-gray)"><MarketingChannelLabel :channel="competitor.channel" /></span>
            <span class="text-lg tabular-nums">{{ count(competitor.followers) }}</span>
            <span class="text-xs" :class="changeClass(competitor)">{{ changeText(competitor) }}</span>
          </button>
        </li>
      </ul>

      <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div class="flex min-w-0 flex-col gap-4">
          <MarketingPanel v-if="selected" :title="selected.name" :hint="selected.checked_on ? t('marketing.competitors.checked', { date: dateFormat(selected.checked_on) }) : undefined">
            <template #actions>
              <div class="flex gap-1">
                <UButton size="sm" color="neutral" variant="outline" icon="material-symbols:edit-outline" :label="t('marketing.competitors.update')" data-cy="competitor-edit" @click="openEdit(selected)" />
                <UButton size="sm" color="neutral" variant="ghost" icon="material-symbols:delete-outline" :aria-label="t('marketing.common.delete')" data-cy="competitor-delete" @click="requestDelete(selected)" />
              </div>
            </template>
            <dl class="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2" data-cy="competitor-detail">
              <div><dt class="text-xs text-(--color-gray)">{{ t('marketing.fields.followers') }}</dt><dd>{{ selected.followers.toLocaleString('en-US') }} <span class="text-xs" :class="changeClass(selected)">{{ changeText(selected) }}</span></dd></div>
              <div>
                <dt class="text-xs text-(--color-gray)">{{ t('marketing.competitors.account') }}</dt>
                <dd class="truncate"><a v-if="selected.url" :href="selected.url" target="_blank" rel="noopener noreferrer" class="text-(--color-primary) underline">{{ selected.handle || selected.url }}</a><template v-else>{{ selected.handle || '-' }}</template></dd>
              </div>
              <div class="sm:col-span-2"><dt class="text-xs text-(--color-gray)">{{ t('marketing.competitors.note') }}</dt><dd class="break-words whitespace-pre-line">{{ selected.note || '-' }}</dd></div>
            </dl>
          </MarketingPanel>

          <MarketingPanel :title="t('marketing.competitors.hooks')" :hint="t('marketing.competitors.hooksHint')">
            <p v-if="hooks.length === 0" class="text-sm text-(--color-gray)">{{ t('marketing.competitors.hooksEmpty') }}</p>
            <ol v-else class="divide-y divide-(--color-light-gray-2)" data-cy="competitor-hooks">
              <li v-for="competitor in hooks" :key="competitor.id" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <p class="text-sm break-words">{{ competitor.best_hook }}</p>
                  <p class="mt-1 text-xs text-(--color-gray)">{{ [competitor.name, competitor.best_hook_views ? t('marketing.common.views', { count: count(competitor.best_hook_views) }) : ''].filter(Boolean).join(' · ') }}</p>
                </div>
                <UButton
                  class="shrink-0 self-start rounded-full sm:self-center"
                  size="sm"
                  variant="outline"
                  :icon="isSaved(competitor) ? 'material-symbols:check' : undefined"
                  :label="t(isSaved(competitor) ? 'marketing.competitors.savedHook' : 'marketing.competitors.saveHook')"
                  :disabled="isSaved(competitor)"
                  :loading="savingHook === competitor.id"
                  :data-cy="`competitor-save-hook-${competitor.id}`"
                  @click="saveHook(competitor)"
                />
              </li>
            </ol>
          </MarketingPanel>
        </div>
        <MarketingActionCard class="self-start" :title="t('marketing.competitors.gapTitle')" :body="t('marketing.competitors.gapBody')" :action-label="t('marketing.competitors.gapButton')" @action="dialogs?.openAdd({ source: 'market_gap' })" />
      </div>
    </template>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" />
      <MarketingCompetitorCountsModal v-model:open="countsOpen" :competitors="researchStore.competitors" />
      <MarketingCompetitorModal v-model:open="modalOpen" :competitor="editing" @submit="onSave" />
      <CrmConfirmDeleteModal v-model:open="deleteOpen" :name="deleteTarget?.name" @confirm="onDelete" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// Competitors as the team last checked them. The CRM reads no platform, so a
// page like this is only as fresh as "Checked on".
const { t } = useI18n()
useHead({ title: t('marketing.competitors.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { dateFormat } = useFormatter()
const { count } = useMarketingLabels()
const researchStore = useMarketingResearchStore()
const dialogs = useTemplateRef('dialogs')

const competitors = computed(() => [...researchStore.competitors].sort((a, b) => b.followers - a.followers))
const pickedId = useQuerySyncedRef('id', '')
const selected = computed(() => competitors.value.find(competitor => String(competitor.id) === pickedId.value) ?? competitors.value[0] ?? null)
const hooks = computed(() => competitors.value.filter(competitor => competitor.best_hook).sort((a, b) => b.best_hook_views - a.best_hook_views))

const changeText = (competitor: MarketingCompetitor) => {
  const change = competitor.followers_change
  if (change === null || !competitor.change_since) return t('marketing.competitors.noChange')
  return t('marketing.competitors.change', { change: `${change > 0 ? '+' : ''}${change.toLocaleString('en-US')}`, date: dateFormat(competitor.change_since) })
}
const changeClass = (competitor: MarketingCompetitor) =>
  (!competitor.followers_change ? 'text-(--color-gray)' : competitor.followers_change > 0 ? 'text-(--color-success-text)' : 'text-(--color-danger-text)')

const loading = ref(true)
const savedTexts = ref<string[]>([])
const load = async () => {
  try {
    await researchStore.fetchCompetitors()
  } catch (err) {
    notifyApiError(err, load)
  } finally {
    loading.value = false
  }
}
guardMounted(() => {
  load()
  researchStore.fetchHooks({ limit: 1 }).then((library) => { savedTexts.value = library.saved.map(hook => hook.text) }).catch(() => {})
})

const isSaved = (competitor: MarketingCompetitor) => savedTexts.value.includes(competitor.best_hook)
const savingHook = ref<number | null>(null)
const saveHook = async (competitor: MarketingCompetitor) => {
  savingHook.value = competitor.id
  try {
    await researchStore.addHook({ text: competitor.best_hook, channel: competitor.channel, views: competitor.best_hook_views, competitor_id: competitor.id })
    savedTexts.value.push(competitor.best_hook)
    success(t('marketing.hooks.added'))
  } catch (err) {
    notifyApiError(err)
  } finally {
    savingHook.value = null
  }
}

const countsOpen = ref(false)
const modalOpen = ref(false)
const editing = ref<MarketingCompetitor | null>(null)
const openEdit = (competitor: MarketingCompetitor | null) => {
  editing.value = competitor
  modalOpen.value = true
}
const onSave = async (payload: MarketingCompetitorPayload) => {
  try {
    const saved = editing.value ? await researchStore.patchCompetitor(editing.value.id, payload) : await researchStore.addCompetitor(payload)
    success(t(editing.value ? 'marketing.competitors.updated' : 'marketing.competitors.added'))
    pickedId.value = String(saved.id)
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<MarketingCompetitor>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await researchStore.removeCompetitor(deleteTarget.value.id)
    success(t('marketing.competitors.deleted'))
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}

const headerActions = computed<CrmHeaderAction[]>(() => [
  ...(competitors.value.length
    ? [{ key: 'counts', label: t('marketing.competitors.updateCounts'), icon: 'material-symbols:group-outline', dataCy: 'competitor-counts', onSelect: () => { countsOpen.value = true } }]
    : []),
  { key: 'add', label: t('marketing.competitors.add'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'competitor-add', onSelect: () => openEdit(null) },
])
</script>
