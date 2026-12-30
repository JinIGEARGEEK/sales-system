<template>
  <!-- Ready-to-copy links that say which post or ad someone came from. For a
  content card: one per channel. For an ad campaign: its own. -->
  <UModal
    :open="open"
    :title="t('marketing.trackedLink.title')"
    :description="t(campaign ? 'marketing.trackedLink.descriptionAd' : 'marketing.trackedLink.descriptionPost')"
    :ui="{ content: 'max-w-xl' }"
    @update:open="value => emit('update:open', value)"
  >
    <template #body>
      <p v-if="campaign && !campaign.utm_campaign.trim()" class="rounded-md bg-(--color-light-gray-1) p-3 text-sm" data-cy="tracked-link-no-tag">{{ t('marketing.trackedLink.noTag') }}</p>
      <div v-else class="flex flex-col gap-4">
        <div>
          <InputText v-model="page" :label="t('marketing.trackedLink.page')" name="tracked_page" inputmode="url" placeholder="https://" data-cy="tracked-link-page" />
          <p class="mt-1 text-xs" :class="page.trim() && !valid ? 'text-(--color-danger-text)' : 'text-(--color-gray)'">
            {{ t(page.trim() && !valid ? 'marketing.trackedLink.invalid' : 'marketing.trackedLink.pageHint') }}
          </p>
        </div>
        <ul v-if="valid" class="flex flex-col gap-2" data-cy="tracked-links">
          <li v-for="row in rows" :key="row.key" class="flex items-center gap-3 rounded-lg border border-(--color-card-border) p-2.5">
            <span class="min-w-0 flex-1">
              <span class="block text-sm">{{ row.name }}</span>
              <span class="block truncate text-xs text-(--color-gray)" :title="row.url" :data-cy="`tracked-link-${row.key}`">{{ row.url }}</span>
            </span>
            <UButton size="sm" variant="outline" class="shrink-0 rounded-full" icon="material-symbols:content-copy-outline" :label="t('marketing.shared.copyLink')" :aria-label="t('marketing.trackedLink.copy', { name: row.name })" :data-cy="`tracked-link-copy-${row.key}`" @click="async () => { await copyText(row.url, t('marketing.shared.linkCopied')) }" />
          </li>
        </ul>
        <p class="text-xs text-(--color-dark-gray)">{{ t('marketing.trackedLink.formNote') }}</p>
      </div>
    </template>
    <template #footer>
      <ButtonPrimary class="ml-auto" :label="t('marketing.common.close')" cancel @click="emit('update:open', false)" />
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  open: boolean
  card?: Pick<ContentCard, 'id' | 'posts'> | null
  campaign?: AdCampaign | null
}>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const { t } = useI18n()
const { copyText } = useCopyText()
const { notifyApiError } = useApiErrorNotifier()
const { channelLabel } = useMarketingLabels()
const { platformLabel } = useAdPlatforms()
const settingsStore = useMarketingSettingsStore()

// Starts from the team's usual page (Board settings), unless one was typed.
const page = ref('')
watch(() => props.open, async (open) => {
  if (!open) return
  page.value = settingsStore.settings.website_url ?? ''
  if (settingsStore.loaded) return
  try {
    const { website_url } = await settingsStore.fetch()
    if (!page.value) page.value = website_url ?? ''
  } catch (err) {
    notifyApiError(err)
  }
})

// The channels the card is planned on, else all of them.
const channels = computed(() => {
  const planned = new Set(livePosts({ posts: props.card?.posts ?? [] }).map(post => post.channel))
  return planned.size ? SOCIAL_CHANNELS.filter(channel => planned.has(channel)) : SOCIAL_CHANNELS
})
const rows = computed(() => {
  const all = props.campaign
    ? [{ key: props.campaign.platform as string, name: platformLabel(props.campaign.platform), tags: adLinkTags(props.campaign) }]
    : props.card
      ? channels.value.map(channel => ({ key: channel as string, name: channelLabel(channel), tags: contentLinkTags(props.card!.id, channel) }))
      : []
  return all.flatMap(({ key, name, tags }) => {
    const url = trackedLink(page.value, tags)
    return url ? [{ key, name, url }] : []
  })
})
const valid = computed(() => rows.value.length > 0)
</script>
