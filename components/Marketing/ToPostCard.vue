<template>
  <!-- One piece whose time has come: per channel, take the caption to the
  platform, then say it is out. Made to be used on the phone that posts. -->
  <article class="flex flex-col gap-3 rounded-lg border border-(--color-card-border) bg-white p-4" :data-cy="`to-post-${card.id}`">
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div class="flex min-w-0 flex-col gap-1.5">
        <button type="button" class="cursor-pointer self-start rounded text-left text-sm font-medium break-words hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-focus)" @click="emit('open', card)">{{ card.title }}</button>
        <MarketingContentChips :card="card" />
      </div>
      <UButton v-if="card.file_url" size="sm" color="neutral" variant="outline" class="rounded-full" icon="material-symbols:open-in-new" :label="t('marketing.card.openFile')" :to="card.file_url" target="_blank" external />
    </div>
    <ul class="divide-y divide-(--color-light-gray-2)">
      <li v-for="post in posts" :key="post.id" class="flex flex-col gap-2 py-3 last:pb-0" :data-cy="`to-post-${card.id}-${post.channel}`">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <MarketingChannelLabel :channel="post.channel" />
          <span class="text-(--color-dark-gray)">{{ post.post_date === today ? post.post_time : `${weekdayDay(post.post_date)} ${post.post_time}` }}</span>
          <span v-if="post.status === 'failed'" class="inline-flex items-center gap-1 text-xs text-(--color-danger-text)">
            <UIcon :name="POST_STATUS_ICONS.failed" class="size-4" aria-hidden="true" />{{ post.failure_reason || t('marketing.postStatus.failed') }}
          </span>
        </div>
        <Form class="flex flex-col gap-2 sm:flex-row sm:items-start" @submit="(values: Record<string, unknown>, actions: SubmissionContext) => mark(post, values, actions)">
          <UButton
            size="sm"
            variant="outline"
            class="justify-center rounded-full max-sm:min-h-11"
            :icon="card.captions[post.channel] ? 'material-symbols:content-copy-outline' : 'material-symbols:open-in-new'"
            :label="t(card.captions[post.channel] ? 'marketing.toPost.copyAndOpen' : 'marketing.toPost.open', { channel: channelLabel(post.channel) })"
            :data-cy="`to-post-copy-${post.channel}`"
            @click="copyAndOpen(post.channel)"
          />
          <InputText v-model="urls[post.id]" class="min-w-0 flex-1" size="sm" name="post_url" inputmode="url" :placeholder="t('marketing.toPost.linkPlaceholder')" :aria-label="`${t('marketing.posts.url')}, ${channelLabel(post.channel)}`" :data-cy="`to-post-url-${post.channel}`" />
          <UButton type="submit" size="sm" color="success" class="justify-center rounded-full max-sm:min-h-11" icon="material-symbols:check" :label="t('marketing.toPost.posted')" :loading="busy === post.id" :disabled="busy !== null" :data-cy="`to-post-mark-${post.channel}`" />
        </Form>
      </li>
    </ul>
    <UButton v-if="posts.length > 1" class="self-start p-0" size="sm" variant="link" icon="material-symbols:done-all" :label="t('marketing.toPost.postedAll', { count: posts.length })" :loading="busy === 'all'" :disabled="busy !== null" :data-cy="`to-post-all-${card.id}`" @click="markAll" />
  </article>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionContext } from 'vee-validate'
import { POST_STATUS_ICONS, POSTING_URLS } from '~/constants/marketing'

const props = defineProps<{ card: ContentCard, posts: ContentPost[] }>()
const emit = defineEmits<{ open: [card: ContentCard] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()
const { copyText } = useCopyText()
const { notifyApiError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const { channelLabel, weekdayDay } = useMarketingLabels()
const { announcePosted } = useContentActions()
const contentStore = useMarketingContentStore()
const resultsStore = useMarketingResultsStore()

const today = toDateInputValue(new Date())

const copyAndOpen = async (channel: SocialChannel) => {
  const caption = props.card.captions[channel]
  // Nothing copied: stay, so the message about it is read.
  if (caption && !await copyText(caption, t('marketing.posts.captionCopied'), t('marketing.posts.copyFailed'))) return
  window.open(POSTING_URLS[channel], '_blank', 'noopener')
}

const urls = reactive<Record<number, string>>(Object.fromEntries(props.posts.map(post => [post.id, post.post_url])))
const busy = ref<number | 'all' | null>(null)
const write = (post: ContentPost) => contentStore.patchPost(post.id, { status: 'posted', post_url: (urls[post.id] ?? '').trim() })

const mark = async (post: ContentPost, values: Record<string, unknown>, { setErrors }: Pick<SubmissionContext, 'setErrors'>) => {
  if (busy.value !== null) return
  busy.value = post.id
  const before = props.card
  try {
    announcePosted(before, await write(post))
  } catch (err) {
    showFormErrors(err, setErrors, values)
  } finally {
    busy.value = null
  }
}
const markAll = async () => {
  if (busy.value !== null) return
  busy.value = 'all'
  const before = props.card
  let saved: ContentCard = before
  const { done, error } = await resultsStore.saveEach([...props.posts], async (post) => { saved = await write(post) })
  if (done) announcePosted(before, saved, done)
  if (error) notifyApiError(error)
  busy.value = null
}
</script>
