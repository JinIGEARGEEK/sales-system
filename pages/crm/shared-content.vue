<template>
  <CrmListPage
    page-key="shared-content"
    :title="t('marketing.shared.heading')"
    :description="t('marketing.shared.subheading')"
    :actions="headerActions"
    :can-access="canAccess"
  >
    <template #tabs>
      <TabStrip v-model="tab" class="mb-4" :items="tabItems" data-cy="shared-content-tabs" />
    </template>

    <template v-if="tab === 'posts'">
      <div v-if="cardId" class="mb-3 flex flex-wrap items-center gap-3 text-sm text-(--color-dark-gray)" data-cy="shared-one-post">
        {{ t('marketing.shared.onePost') }}
        <UButton size="sm" variant="link" class="p-0" :label="t('marketing.shared.showAll')" data-cy="shared-show-all" @click="showAll" />
      </div>
      <InputText v-else v-model="search" class="mb-4 max-w-xl" size="sm" icon="material-symbols:search" :placeholder="t('marketing.shared.searchPlaceholder')" :aria-label="t('marketing.shared.searchPlaceholder')" name="search" data-cy="shared-search" />
    </template>

    <div v-if="loading && rows.length === 0" class="flex flex-col gap-3"><USkeleton v-for="n in 4" :key="n" class="h-28 w-full rounded-lg" /></div>
    <TableEmpty
      v-else-if="rows.length === 0"
      :icon="tab === 'posts' ? 'material-symbols:share-outline' : 'material-symbols:lightbulb-outline'"
      :title="emptyText.title"
      :description="emptyText.description"
      :action-label="tab === 'ideas' ? t('marketing.sendIdea.button') : undefined"
      :filtered="tab === 'posts' && !cardId && !!search.trim()"
      @action="openIdea()"
      @clear-filters="() => { search = '' }"
    />
    <template v-else>
      <ul class="flex max-w-4xl flex-col gap-3" :class="{ 'opacity-60': loading }" :aria-busy="loading" data-cy="shared-content-list">
        <li v-for="row in rows" :key="row.key" class="flex flex-col gap-2 rounded-lg border border-(--color-card-border) bg-white p-4" :data-cy="`shared-${row.key}`">
          <div class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <p class="min-w-0 text-sm font-medium break-words">{{ row.title }}</p>
            <UBadge v-if="row.status" size="sm" variant="subtle" :color="row.status.color">{{ row.status.label }}</UBadge>
          </div>
          <CrmClampedText v-if="row.text" :lines="3" class="text-sm text-(--color-dark-gray)"><p class="break-words whitespace-pre-line">{{ row.text }}</p></CrmClampedText>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <MarketingContentLinks :links="row.links" :title="row.title" />
            <span class="text-xs text-(--color-gray)">{{ row.meta }}</span>
          </div>
        </li>
      </ul>
      <TablePagination v-if="total > 10" class="max-w-4xl" :total="total" :total-page="totalPage" :page="page" :per-page="perPage" is-show-total @change-page="onChangePage" @change-per-page="onChangePerPage" />
    </template>
  </CrmListPage>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SALES_PIPELINE_ROLES } from '~/constants/roles'

// What Sales uses of Marketing mode: live posts to send a customer, and what
// became of the ideas they sent in. A content_request_posted alert opens it
// on that one post (`?card=<id>`).
const { t } = useI18n()
useHead({ title: t('marketing.shared.pageTitle') })

const { canAccess, guardMounted } = usePageAccess(...SALES_PIPELINE_ROLES)
const { formatLabel, shortDay } = useMarketingLabels()
const { toDateInputValue } = useFormatter()
const { openIdea, sentIdeas } = useQuickAdd()
const salesStore = useMarketingSalesStore()

const TABS = ['posts', 'ideas'] as const
const picked = useQuerySyncedRef<typeof TABS[number]>('tab', 'posts', 0, TABS)
const tab = computed<string | number>({ get: () => picked.value, set: (value) => { picked.value = value as typeof TABS[number] } })
const tabItems = computed(() => TABS.map(value => ({ value, label: t(`marketing.shared.tabs.${value}`) })))

const search = useQuerySyncedRef('search', '', 400)
const cardParam = useQuerySyncedRef('card')
const cardId = computed(() => (/^\d+$/.test(cardParam.value) ? Number(cardParam.value) : 0))
const showAll = () => { cardParam.value = 'all' }

interface SharedRow {
  key: string
  title: string
  text: string
  meta: string
  links: ContentLink[]
  status: { label: string, color: 'success' | 'info' | 'neutral' } | null
}
const postRow = (post: SharedContent): SharedRow => ({
  key: post.key,
  title: post.title,
  text: post.text,
  meta: [...(post.format ? [formatLabel(post.format)] : []), shortDay(post.posted_on)].join(' · '),
  links: post.links,
  status: null,
})
const ideaRow = (idea: IdeaRequest): SharedRow => ({
  key: `idea-${idea.id}`,
  title: idea.title,
  text: idea.stage === 'dropped' && idea.drop_reason ? t('marketing.drop.because', { reason: idea.drop_reason }) : '',
  meta: t('marketing.shared.sentOn', { date: shortDay(toDateInputValue(new Date(idea.created_at))) }),
  links: idea.links,
  status: {
    label: t(`marketing.shared.status.${idea.stage}`),
    color: idea.stage === 'posted' ? 'success' : idea.stage === 'idea' || idea.stage === 'dropped' ? 'neutral' : 'info',
  },
})

const { rows, total, totalPage, page, perPage, loading, fetch, refetchFromStart, refetchDebounced, onChangePage, onChangePerPage } = useServerListPage<SharedRow>(
  async (params) => {
    const paging = { page: Number(params.page), per_page: Number(params.per_page) }
    if (picked.value === 'ideas') {
      const answer = await salesStore.fetchMyIdeas(paging)
      return { ...answer, items: answer.items.map(ideaRow) }
    }
    const answer = await salesStore.fetchShared({ ...paging, ...(cardId.value ? { card_id: cardId.value } : { q: search.value.trim() || undefined }) })
    return { ...answer, items: answer.items.map(postRow) }
  },
  () => ({}),
  10,
  { syncQuery: true },
)
guardMounted(fetch)
watch([picked, cardId], () => {
  rows.value = []
  refetchFromStart()
})
watch(search, () => refetchDebounced())
// An idea sent from this page's own button shows up in the list.
watch(sentIdeas, () => { if (picked.value === 'ideas') refetchFromStart() })

const emptyText = computed(() => {
  const key = picked.value === 'ideas' ? 'ideasEmpty' : cardId.value ? 'noLink' : 'empty'
  return { title: t(`marketing.shared.${key}Title`), description: t(`marketing.shared.${key}Description`) }
})

const headerActions = computed<CrmHeaderAction[]>(() => [
  { key: 'idea', label: t('marketing.sendIdea.button'), icon: 'material-symbols:lightbulb-outline', primary: true, dataCy: 'shared-send-idea', onSelect: () => openIdea() },
])
</script>
