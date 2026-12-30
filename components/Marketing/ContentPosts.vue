<template>
  <!-- A card's posts, one per channel. The CRM doesn't publish: someone posts
  by hand (caption one click away), marks the channel here, and a week later
  adds its results in the same place. -->
  <div class="flex flex-col gap-3" data-cy="content-posts">
    <p v-if="posts.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('marketing.posts.none') }}</p>
    <p v-else-if="canEdit && hasOpen" class="text-xs text-(--color-gray)">{{ t('marketing.posts.byHand') }}</p>
    <article v-for="post in posts" :key="post.id" class="flex flex-col gap-2 rounded-lg border border-(--color-card-border) p-3" :data-cy="`content-post-${post.channel}`">
      <div class="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span class="flex flex-wrap items-center gap-2">
          <MarketingChannelLabel :channel="post.channel" />
          <span class="text-(--color-dark-gray)">{{ dateFormat(post.post_date) }} {{ post.post_time }}</span>
        </span>
        <UBadge :color="POST_STATUS_COLORS[post.status]" variant="subtle" size="sm" class="gap-1">
          <UIcon :name="POST_STATUS_ICONS[post.status]" class="size-3.5" aria-hidden="true" />{{ t(`marketing.postStatus.${post.status}`) }}
        </UBadge>
      </div>
      <p v-if="post.status === 'failed' && post.failure_reason" class="text-xs text-(--color-danger-text)">{{ post.failure_reason }}</p>
      <a v-if="post.post_url" :href="post.post_url" target="_blank" rel="noopener noreferrer" class="truncate text-xs text-(--color-primary) underline">{{ post.post_url }}</a>

      <dl v-if="post.results && resultsFor !== post.id" class="flex flex-wrap gap-x-4 gap-y-1 text-xs" :data-cy="`post-results-${post.channel}`">
        <div v-for="field in RESULT_FIELDS" :key="field" class="flex gap-1">
          <dt class="text-(--color-gray)">{{ t(`marketing.fields.${field}`) }}</dt>
          <dd class="tabular-nums">{{ count(post.results[field]) }}</dd>
        </div>
      </dl>
      <p v-else-if="post.results_due && canEdit && resultsFor !== post.id" class="text-xs text-(--color-dark-gray)">{{ t('marketing.postResults.waiting') }}</p>

      <div class="flex flex-wrap gap-2">
        <UButton v-if="card.captions[post.channel]" size="xs" color="neutral" variant="outline" icon="material-symbols:content-copy-outline" :label="t('marketing.posts.copyCaption')" @click="copyCaption(post.channel)" />
        <template v-if="canEdit && open?.id !== post.id">
          <UButton v-if="post.status === 'scheduled' || post.status === 'failed'" size="xs" color="success" variant="outline" icon="material-symbols:check" :label="t('marketing.posts.markPosted')" :data-cy="`post-mark-posted-${post.channel}`" @click="start(post, 'posted')" />
          <UButton v-if="post.status === 'scheduled'" size="xs" color="error" variant="outline" icon="material-symbols:error-outline" :label="t('marketing.posts.markFailed')" @click="start(post, 'failed')" />
          <UButton v-if="post.status === 'failed'" size="xs" color="neutral" variant="outline" icon="material-symbols:refresh" :label="t('marketing.posts.retry')" :data-cy="`post-retry-${post.channel}`" @click="start(post, 'scheduled')" />
          <UButton
            v-if="post.status === 'posted' && resultsFor !== post.id"
            size="xs"
            :color="post.results ? 'neutral' : 'primary'"
            variant="outline"
            icon="material-symbols:query-stats"
            :label="t(post.results ? 'marketing.postResults.update' : 'marketing.postResults.add')"
            :data-cy="`post-add-results-${post.channel}`"
            @click="() => { resultsFor = post.id }"
          />
          <UButton v-if="post.status === 'posted'" size="xs" color="neutral" variant="ghost" icon="material-symbols:undo" :label="t('marketing.posts.undo')" @click="undo(post)" />
        </template>
      </div>

      <MarketingPostResultsForm v-if="resultsFor === post.id" :post="post" @cancel="() => { resultsFor = null }" @saved="openNextResults" />
      <Form v-if="open?.id === post.id" class="flex flex-col gap-2 rounded-md bg-(--color-light-gray-1) p-2" @submit="save">
        <InputText v-if="mode === 'posted'" v-model="form.post_url" :label="t('marketing.posts.url')" name="post_url" inputmode="url" placeholder="https://" size="sm" />
        <InputText v-else-if="mode === 'failed'" v-model="form.failure_reason" :label="t('marketing.posts.reason')" name="failure_reason" rules="max:300" size="sm" />
        <div v-else class="grid grid-cols-2 gap-2">
          <InputDatePicker v-model="form.post_date" :label="t('marketing.fields.date')" name="post_date" rules="required" />
          <InputText v-model="form.post_time" type="time" :label="t('marketing.fields.time')" name="post_time" rules="required" />
        </div>
        <div class="flex justify-end gap-2">
          <UButton size="xs" color="neutral" variant="ghost" :label="t('marketing.common.cancel')" @click="() => { open = null }" />
          <UButton size="xs" type="submit" :loading="saving" :label="t(`marketing.posts.confirm.${mode}`)" :data-cy="`post-confirm-${post.channel}`" />
        </div>
      </Form>
    </article>
    <div v-if="canEdit && posts.length" class="flex flex-wrap gap-2">
      <UButton size="sm" color="neutral" variant="outline" icon="material-symbols:edit-calendar-outline" :label="t('marketing.posts.editPlan')" :to="{ path: '/marketing/scheduler', query: { card: card.id } }" />
      <UButton size="sm" color="neutral" variant="outline" icon="material-symbols:add-link" :label="t('marketing.trackedLink.button')" data-cy="content-tracked-link" @click="() => { linkOpen = true }" />
      <UButton v-if="hasOpen" size="sm" color="error" variant="ghost" icon="material-symbols:event-busy-outline" :label="t('marketing.posts.cancelPlan')" data-cy="content-cancel-schedule" @click="async () => { await cancelSchedule(card) }" />
    </div>
    <MarketingTrackedLinkModal v-model:open="linkOpen" :card="card" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionHandler } from 'vee-validate'
import { POST_STATUS_COLORS, POST_STATUS_ICONS } from '~/constants/marketing'

const props = defineProps<{ card: ContentCard, canEdit: boolean }>()

const { t } = useI18n()
const { dateFormat } = useFormatter()
const { success } = useNotify()
const { copyText } = useCopyText()
const { count } = useMarketingLabels()
const { notifyApiError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const contentStore = useMarketingContentStore()
const settingsStore = useMarketingSettingsStore()
const { cancelSchedule, announcePosted } = useContentActions()

const posts = computed(() => livePosts(props.card))
const linkOpen = ref(false)
const hasOpen = computed(() => posts.value.some(post => post.status !== 'posted'))

const RESULT_FIELDS: SocialPostCount[] = ['views', 'reach', 'likes', 'comments', 'saves', 'shares']
// The post whose numbers are being typed: the first one that is due opens by
// itself, and saving it opens the next.
const firstDue = () => (props.canEdit ? posts.value.find(post => post.results_due)?.id ?? null : null)
const resultsFor = ref<number | null>(firstDue())
const openNextResults = async () => {
  resultsFor.value = null
  // The saved card arrives through the store.
  await nextTick()
  resultsFor.value = firstDue()
}

// The row being marked, and as what.
const open = ref<ContentPost | null>(null)
const mode = ref<'posted' | 'failed' | 'scheduled'>('posted')
const form = reactive({ post_url: '', failure_reason: '', post_date: '', post_time: '' })
const start = (post: ContentPost, as: 'posted' | 'failed' | 'scheduled') => {
  // A retry starts from the planned time while it is still ahead, else from
  // the channel's suggested one.
  const setting = settingsStore.settings.channels.find(row => row.channel === post.channel)
  const slot = isSlotInPast(post) && setting ? suggestedSlot(setting) : post
  Object.assign(form, { post_url: post.post_url, failure_reason: '', post_date: slot.post_date, post_time: slot.post_time })
  mode.value = as
  open.value = post
}

const saving = ref(false)
const save: SubmissionHandler = async (values, { setErrors }) => {
  if (!open.value || saving.value) return
  saving.value = true
  const changes: ContentPostPatch = mode.value === 'posted'
    ? { status: 'posted', post_url: form.post_url.trim() }
    : mode.value === 'failed'
      ? { status: 'failed', failure_reason: form.failure_reason.trim() }
      : { status: 'scheduled', post_date: form.post_date, post_time: form.post_time }
  try {
    const before = props.card
    const saved = await contentStore.patchPost(open.value.id, changes)
    if (mode.value === 'posted') announcePosted(before, saved)
    else success(t(`marketing.posts.saved.${mode.value}`))
    open.value = null
  } catch (err) {
    showFormErrors(err, setErrors, values)
  } finally {
    saving.value = false
  }
}
const undo = async (post: ContentPost) => {
  try {
    await contentStore.patchPost(post.id, { status: 'scheduled' })
    success(t('marketing.posts.saved.undone'))
  } catch (err) {
    notifyApiError(err)
  }
}

const copyCaption = async (channel: SocialChannel) => {
  await copyText(props.card.captions[channel] ?? '', t('marketing.posts.captionCopied'), t('marketing.posts.copyFailed'))
}
</script>
