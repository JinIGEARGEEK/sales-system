<template>
  <!-- Posts out for a week with no numbers yet, each with its own small form:
  the whole round of results in one place. Shows only while there are any. -->
  <MarketingPanel v-if="rows.length > 0" :title="`${t('marketing.postResults.listTitle')} (${rows.length})`" :hint="t('marketing.postResults.listHint')">
    <ul class="divide-y divide-(--color-light-gray-2)" data-cy="results-due">
      <li v-for="row in visible" :key="row.post.id" class="flex flex-col gap-2 py-2.5" :data-cy="`results-due-${row.post.id}`">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="min-w-0 text-sm">
            <span class="block break-words">{{ row.card.title }}</span>
            <span class="flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)">
              <MarketingChannelLabel :channel="row.post.channel" />
              {{ t('marketing.postResults.postedOn', { date: shortDay(row.post.post_date) }) }}
            </span>
          </span>
          <span class="flex items-center gap-2">
            <UButton v-if="row.post.post_url" size="sm" color="neutral" variant="ghost" icon="material-symbols:open-in-new" :label="t('marketing.postResults.openPost')" :to="row.post.post_url" target="_blank" external />
            <UButton v-if="openId !== row.post.id" size="sm" variant="outline" class="rounded-full" :label="t('marketing.postResults.add')" :data-cy="`results-due-add-${row.post.id}`" @click="() => { openId = row.post.id }" />
          </span>
        </div>
        <MarketingPostResultsForm v-if="openId === row.post.id" :key="row.post.id" :post="row.post" @cancel="() => { openId = null }" @saved="onSaved(row.post.id)" />
      </li>
    </ul>
    <UButton v-if="hiddenCount > 0" class="mt-2 p-0" variant="link" size="sm" :label="expanded ? t('marketing.common.showLess') : t('marketing.common.showMore', { count: hiddenCount })" :aria-expanded="expanded" @click="toggle" />
  </MarketingPanel>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  // GET /marketing/insights' work.results_due: loads the list once there is
  // something in it.
  count: number
}>()

const SHOWN = 5

const { t } = useI18n()
const { notifyApiError } = useApiErrorNotifier()
const { shortDay } = useMarketingLabels()
const contentStore = useMarketingContentStore()

const cards = ref<ContentCard[]>([])
const load = async () => {
  if (props.count === 0) {
    cards.value = []
    return
  }
  try {
    cards.value = await contentStore.fetchAll({ results_due: true })
  } catch (err) {
    notifyApiError(err)
  }
}
watch(() => props.count, load, { immediate: true })

// Oldest first: the numbers fade from the platform's own lists first there.
const rows = computed(() => cards.value
  .flatMap(card => card.posts.filter(post => post.results_due).map(post => ({ card, post })))
  .sort((a, b) => a.post.post_date.localeCompare(b.post.post_date) || a.post.id - b.post.id))
const { visible, hiddenCount, expanded, toggle } = useShowMore(() => rows.value, SHOWN)

// Saving opens the next one, so a round of numbers is one flow.
const openId = ref<number | null>(null)
const onSaved = (postId: number) => {
  const next = rows.value[rows.value.findIndex(row => row.post.id === postId) + 1]
  cards.value = cards.value.map(card => ({ ...card, posts: card.posts.map(post => (post.id === postId ? { ...post, results_due: false } : post)) }))
  openId.value = next?.post.id ?? null
}
</script>
