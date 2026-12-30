<template>
  <CrmListPage page-key="marketing-hooks" :title="t('marketing.hooks.heading')" :description="t('marketing.hooks.subheading')" :actions="headerActions" :filter-count="activeCount" :can-access="canAccess" @clear-filters="clearFilters">
    <template #tabs><MarketingSectionTabs /></template>
    <template #filters>
      <div class="flex flex-col gap-2 sm:flex-row">
        <InputText v-model="search" class="flex-1" icon="material-symbols:search" :placeholder="t('marketing.hooks.searchPlaceholder')" name="search" data-cy="hook-search" />
        <InputSelect v-model="channel" class="w-full sm:w-48" :options="channelFilterOptions" :aria-label="t('marketing.fields.channel')" name="channelFilter" />
      </div>
    </template>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.hooks.own')" :hint="t('marketing.hooks.ownHint')">
          <div v-if="loading" class="flex flex-col gap-2"><USkeleton v-for="n in 5" :key="n" class="h-14 w-full" /></div>
          <TableEmpty
            v-else-if="!library?.own.length"
            icon="material-symbols:format-quote-outline"
            :title="t('marketing.hooks.ownEmpty')"
            :description="t('marketing.hooks.ownEmptyHint')"
            :filtered="activeCount > 0"
            @clear-filters="clearFilters"
          />
          <template v-else>
            <ol class="divide-y divide-(--color-light-gray-2)" data-cy="hooks-own">
              <li v-for="hook in library.own" :key="hook.post_id" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div class="min-w-0">
                  <p class="text-sm break-words">{{ hook.text }}</p>
                  <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-gray)">
                    <MarketingChannelLabel :channel="hook.channel" />
                    <span>{{ t('marketing.common.views', { count: count(hook.views) }) }}</span>
                    <span>{{ shortDay(hook.posted_on) }}</span>
                    <MarketingTimesNormal :times="hook.times_normal" />
                  </p>
                </div>
                <UButton class="shrink-0 self-start rounded-full sm:self-center" size="sm" variant="outline" :label="t('marketing.hooks.use')" :data-cy="`hook-use-${hook.post_id}`" @click="use(hook.text)" />
              </li>
            </ol>
            <UButton v-if="library.own_total > library.own.length" class="mt-2" size="sm" color="neutral" variant="ghost" block :label="t('marketing.hooks.showMore', { count: library.own_total - library.own.length })" @click="showMore" />
          </template>
        </MarketingPanel>

        <MarketingPanel :title="t('marketing.hooks.saved')" :hint="t('marketing.hooks.savedHint')">
          <div v-if="loading" class="flex flex-col gap-2"><USkeleton v-for="n in 2" :key="n" class="h-12 w-full" /></div>
          <p v-else-if="!library?.saved.length" class="text-sm text-(--color-gray)">{{ t('marketing.hooks.savedEmpty') }}</p>
          <ul v-else class="divide-y divide-(--color-light-gray-2)" data-cy="hooks-saved">
            <li v-for="hook in library.saved" :key="hook.id" class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div class="min-w-0">
                <p class="text-sm break-words">{{ hook.text }}</p>
                <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--color-gray)">
                  <MarketingChannelLabel v-if="hook.channel" :channel="hook.channel" />
                  <span v-if="hook.views">{{ t('marketing.common.views', { count: count(hook.views) }) }}</span>
                  <span v-if="competitorName(hook.competitor_id)">{{ t('marketing.hooks.fromCompetitor', { name: competitorName(hook.competitor_id) }) }}</span>
                </p>
              </div>
              <div class="flex shrink-0 gap-1 self-start sm:self-center">
                <UButton class="rounded-full" size="sm" variant="outline" :label="t('marketing.hooks.use')" @click="use(hook.text)" />
                <UButton size="sm" color="neutral" variant="ghost" icon="material-symbols:delete-outline" :aria-label="t('marketing.hooks.remove', { text: hook.text })" :data-cy="`hook-remove-${hook.id}`" @click="requestDelete(hook)" />
              </div>
            </li>
          </ul>
        </MarketingPanel>
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        <MarketingPanel :title="t('marketing.hooks.byChannel')" :hint="t('marketing.hooks.byChannelHint')">
          <USkeleton v-if="loading" class="h-24 w-full" />
          <p v-else-if="!channelRows.length" class="text-sm text-(--color-gray)">{{ t('marketing.common.notEnough') }}</p>
          <ul v-else class="flex flex-col gap-3 text-sm">
            <li v-for="row in channelRows" :key="row.channel" class="flex items-start justify-between gap-2">
              <span class="min-w-0"><MarketingChannelLabel :channel="row.channel" /><span class="block pl-5.5 text-xs text-(--color-gray)">{{ t('marketing.hooks.winners', { winners: row.winners, posts: row.posts }) }}</span></span>
              <span class="tabular-nums">{{ count(row.median_views) }}</span>
            </li>
          </ul>
        </MarketingPanel>
      </div>
    </div>

    <template #modals>
      <MarketingContentDialogs ref="dialogs" />
      <MarketingHookModal v-model:open="addOpen" @submit="onAdd" />
      <CrmConfirmDeleteModal v-model:open="deleteOpen" :title="t('marketing.hooks.deleteTitle')" :body="t('marketing.hooks.deleteBody', { text: deleteTarget?.text ?? '' })" @confirm="onDelete" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_ROLES } from '~/constants/roles'

// First lines that worked: the team's own posts ranked by views, and lines
// saved from elsewhere. "Use this" starts a script card opening with it.
const PAGE = 12

const { t } = useI18n()
useHead({ title: t('marketing.hooks.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...MARKETING_ROLES)
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const researchStore = useMarketingResearchStore()
const { channelOptions, count, shortDay } = useMarketingLabels()
const dialogs = useTemplateRef('dialogs')

const search = useQuerySyncedRef('search', '', 400)
const channel = useQuerySyncedRef<SocialChannel | 'all'>('channel', 'all', 0, ['all', ...SOCIAL_CHANNELS])
const { activeCount, clear: clearFilters } = useListFilters({ search, filters: [{ ref: channel }] })
const channelFilterOptions = computed<Select[]>(() => [{ label: t('marketing.hooks.allChannels'), value: 'all' }, ...channelOptions.value])

const library = ref<MarketingHookLibrary | null>(null)
const loading = ref(true)
const limit = ref(PAGE)
let seq = 0
const load = async () => {
  const current = ++seq
  try {
    const answer = await researchStore.fetchHooks({ q: search.value.trim() || undefined, channel: channel.value === 'all' ? undefined : channel.value, limit: limit.value })
    if (current === seq) library.value = answer
  } catch (err) {
    if (current === seq) notifyApiError(err, load)
  } finally {
    if (current === seq) loading.value = false
  }
}
const showMore = () => {
  limit.value += PAGE
  return load()
}
let debounce: ReturnType<typeof setTimeout> | undefined
watch([search, channel], ([, nextChannel], [, previousChannel]) => {
  clearTimeout(debounce)
  limit.value = PAGE
  debounce = setTimeout(load, nextChannel === previousChannel ? 400 : 0)
})
onScopeDispose(() => clearTimeout(debounce))
guardMounted(() => {
  load()
  researchStore.fetchCompetitors().catch(() => {})
})

const channelRows = computed(() => (library.value?.channels ?? []).filter(row => row.posts > 0))
const competitorName = (id: number | null) => (id === null ? '' : researchStore.competitors.find(competitor => competitor.id === id)?.name ?? '')

const use = (text: string) => dialogs.value?.openAdd({
  stage: 'script',
  source: 'hook',
  title: text.slice(0, CONTENT_LIMITS.max_title_length),
  hook_options: [text.slice(0, CONTENT_LIMITS.max_hook_length)],
  selected_hook: 0,
  script: scriptFromHook(text, t),
})

const addOpen = ref(false)
const onAdd = async (payload: MarketingHookPayload) => {
  try {
    await researchStore.addHook(payload)
    success(t('marketing.hooks.added'))
    load()
  } catch (err) {
    notifyApiError(err)
    return submitFailure(err)
  }
}
const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<MarketingSavedHook>()
const onDelete = async () => {
  if (!deleteTarget.value) return
  try {
    await researchStore.removeHook(deleteTarget.value.id)
    success(t('marketing.hooks.deleted'))
    load()
  } catch (err) {
    notifyApiError(err)
  }
  closeDelete()
}

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'add', label: t('marketing.hooks.add'), mobileLabel: t('layout.headerActions.add'), icon: 'material-symbols:add', primary: true, dataCy: 'hook-add', onSelect: () => { addOpen.value = true } },
])
</script>
