<template>
  <!-- Posts out for a week with no numbers yet, in one sheet: a whole round of
  results is typed or pasted, then saved once. Shows only while there are
  any. -->
  <MarketingPanel v-if="rows.length > 0" :title="`${t('marketing.postResults.listTitle')} (${rows.length})`" :hint="t('marketing.postResults.listHint')">
    <Form ref="formRef" data-cy="results-due" @submit="save">
      <MarketingCountGrid v-model="counts" :rows="visible" :fields="COUNTS" :rows-label="t('marketing.fields.title')">
        <template #row="{ row }">
          <p class="text-sm break-words">{{ row.title }}</p>
          <p class="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-(--color-gray)">
            <MarketingChannelLabel :channel="row.post.channel" />
            {{ t('marketing.postResults.postedOn', { date: shortDay(row.post.post_date) }) }}
            <a v-if="row.post.post_url" :href="row.post.post_url" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-0.5 text-(--color-primary) hover:underline"><UIcon name="material-symbols:open-in-new" class="size-3.5" aria-hidden="true" />{{ t('marketing.postResults.openPost') }}</a>
          </p>
          <InputText v-if="!row.post.post_url" v-model="urls[row.key]" class="mt-1.5 max-w-sm" size="sm" :name="`${row.key}.post_url`" inputmode="url" :placeholder="t('marketing.toPost.linkPlaceholder')" :aria-label="`${t('marketing.posts.url')}, ${row.label}`" :data-cy="`results-due-url-${row.key}`" />
        </template>
      </MarketingCountGrid>
      <div class="mt-2 flex flex-wrap items-center justify-between gap-2">
        <UButton v-if="hiddenCount > 0" class="p-0" variant="link" size="sm" :label="expanded ? t('marketing.common.showLess') : t('marketing.common.showMore', { count: hiddenCount })" :aria-expanded="expanded" @click="toggle" />
        <span v-else class="text-xs text-(--color-gray)">{{ t('marketing.postResults.pasteHint') }}</span>
        <ButtonPrimary type="submit" class="ml-auto" small :label="filled.length > 1 ? t('marketing.postResults.saveCount', { count: filled.length }) : t('marketing.postResults.save')" :disabled="filled.length === 0" :loading="saving" data-cy="results-due-save" />
      </div>
    </Form>
  </MarketingPanel>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  // GET /marketing/insights' work.results_due: loads the list once there is
  // something in it.
  count: number
}>()

const SHOWN = 10
const COUNTS: SocialPostCount[] = ['views', 'reach', 'likes', 'comments', 'saves', 'shares']

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { channelLabel, shortDay } = useMarketingLabels()
const contentStore = useMarketingContentStore()
const resultsStore = useMarketingResultsStore()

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
  .flatMap(card => card.posts.filter(post => post.results_due).map(post => ({ key: String(post.id), title: card.title, label: `${card.title}, ${channelLabel(post.channel)}`, post })))
  .sort((a, b) => a.post.post_date.localeCompare(b.post.post_date) || a.post.id - b.post.id))
type DueRow = typeof rows.value[number]
const { visible, hiddenCount, expanded, toggle } = useShowMore(() => rows.value, SHOWN)

// What is typed stays by post while saved rows leave the list.
const counts = ref<Record<string, Partial<Record<SocialPostCount, number | undefined>>>>({})
const urls = reactive<Record<string, string>>({})
const urlOf = (row: DueRow) => (urls[row.key] ?? '').trim()
const filled = computed(() => rows.value.filter(row => urlOf(row) || COUNTS.some(field => counts.value[row.key]?.[field] !== undefined)))

const formRef = ref<{ setErrors: (errors: Record<string, string | undefined>) => void } | null>(null)
const saving = ref(false)
const save = async () => {
  if (saving.value || filled.value.length === 0) return
  const noViews = filled.value.filter(row => counts.value[row.key]?.views === undefined)
  if (noViews.length) {
    formRef.value?.setErrors(Object.fromEntries(noViews.map(row => [`${row.key}.views`, t('marketing.postResults.viewsMissing')])))
    return
  }
  saving.value = true
  const sent = filled.value
  const { done, error } = await resultsStore.saveEach(sent, async (row) => {
    await contentStore.saveResults(row.post.id, {
      ...Object.fromEntries(COUNTS.map(field => [field, counts.value[row.key]?.[field] ?? 0])),
      ...(urlOf(row) ? { post_url: urlOf(row) } : {}),
    })
    cards.value = cards.value.map(card => ({ ...card, posts: card.posts.map(post => (post.id === row.post.id ? { ...post, results_due: false } : post)) }))
  })
  if (done) success(done === 1 ? t('marketing.postResults.saved') : t('marketing.postResults.savedCount', { count: done }))
  if (error) {
    notifyApiError(error)
    if (getApiErrorFields(error)?.post_url) formRef.value?.setErrors({ [`${sent[done]!.key}.post_url`]: getApiErrorMessage(error, '') })
  }
  saving.value = false
}
</script>
