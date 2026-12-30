<template>
  <!-- A live post's addresses: one copy button per channel (just "Copy link"
  when there is one), the phone's own share sheet, and a way to open it. -->
  <div class="flex flex-wrap items-center gap-2">
    <template v-for="link in links" :key="link.url">
      <span class="inline-flex items-center">
        <UButton
          size="sm"
          variant="outline"
          class="rounded-full"
          icon="material-symbols:content-copy-outline"
          :label="links.length > 1 ? t('marketing.shared.copyChannelLink', { channel: channelLabel(link.channel) }) : t('marketing.shared.copyLink')"
          :data-cy="`copy-link-${link.channel}`"
          @click="async () => { await copyText(link.url, t('marketing.shared.linkCopied')) }"
        />
        <UButton
          size="sm"
          color="neutral"
          variant="ghost"
          icon="material-symbols:open-in-new"
          :to="link.url"
          target="_blank"
          external
          :aria-label="t('marketing.shared.open', { channel: channelLabel(link.channel) })"
          :title="t('marketing.shared.open', { channel: channelLabel(link.channel) })"
        />
      </span>
    </template>
    <UButton v-if="links.length && canShare" size="sm" color="neutral" variant="outline" class="rounded-full md:hidden" icon="material-symbols:share-outline" :label="t('marketing.shared.share')" @click="share" />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ links: ContentLink[], title: string }>()

const { t } = useI18n()
const { channelLabel } = useMarketingLabels()
const { copyText } = useCopyText()

// Phones open LINE straight from their share sheet.
const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
const share = () => {
  // Closing the sheet rejects: nothing to report.
  navigator.share({ title: props.title, url: props.links[0]!.url }).catch(() => {})
}
</script>
