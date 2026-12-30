<template>
  <!-- How the content board works for this team: who gets a card entering
  production, how long each stage takes, the suggested post times and how
  captions end, and the page tracked links open. -->
  <UModal
    :open="open"
    :title="t('marketing.settings.title')"
    :description="t('marketing.settings.description')"
    :ui="{ content: 'max-w-2xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <div v-if="loadingSettings" class="flex flex-col gap-3"><USkeleton v-for="n in 4" :key="n" class="h-12 w-full" /></div>
      <Form v-show="!loadingSettings" ref="formRef" @submit="onSubmit">
        <div class="flex flex-col gap-5">
          <section>
            <h3 class="text-sm font-medium">{{ t('marketing.settings.makers') }}</h3>
            <p class="mb-2 text-xs text-(--color-gray)">{{ t('marketing.settings.makersHint') }}</p>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InputSelect v-model="form.video_maker_id" :options="makerOptions(form.video_maker_id)" :label="t('marketing.settings.videoMaker')" name="video_maker_id" data-cy="marketing-video-maker" />
              <InputSelect v-model="form.graphics_maker_id" :options="makerOptions(form.graphics_maker_id)" :label="t('marketing.settings.graphicsMaker')" name="graphics_maker_id" data-cy="marketing-graphics-maker" />
            </div>
          </section>
          <section>
            <h3 class="text-sm font-medium">{{ t('marketing.settings.stageDays') }}</h3>
            <p class="mb-2 text-xs text-(--color-gray)">{{ t('marketing.settings.stageDaysHint') }}</p>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <InputText
                v-for="key in STAGE_DAY_KEYS"
                :key="key"
                v-model="form.stage_days[key]"
                thousands
                :label="dayLabel(key)"
                :name="`stage_days.${key}`"
                :rules="`required|min_value:${CONTENT_LIMITS.min_stage_days}|max_value:${CONTENT_LIMITS.max_stage_days}`"
              />
            </div>
          </section>
          <section>
            <h3 class="text-sm font-medium">{{ t('marketing.settings.times') }}</h3>
            <p class="mb-2 text-xs text-(--color-gray)">{{ t('marketing.settings.timesHint') }} {{ t('marketing.settings.captionEndingHint', { link: CAPTION_LINK }) }}</p>
            <ul class="flex flex-col gap-3">
              <li v-for="channel in form.channels" :key="channel.channel" class="grid grid-cols-2 items-end gap-3 rounded-lg bg-(--color-light-gray-1) p-3 sm:grid-cols-[1fr_8rem_8rem]">
                <USwitch v-model="channel.enabled" class="col-span-2 self-center sm:col-span-1" :label="channelLabel(channel.channel)" />
                <InputText v-model="channel.days_ahead" thousands :label="t('marketing.settings.daysAhead')" :name="`channels.${channel.channel}.days_ahead`" :rules="`required|min_value:0|max_value:${CONTENT_LIMITS.max_days_ahead}`" />
                <InputText v-model="channel.time" type="time" :label="t('marketing.fields.time')" :name="`channels.${channel.channel}.time`" rules="required" />
                <InputTextarea v-model="channel.caption_ending" class="col-span-2 sm:col-span-3" :label="t('marketing.settings.captionEnding')" :placeholder="t('marketing.settings.captionEndingPlaceholder')" :name="`caption_ending.${channel.channel}`" rows="2" autoresize maxrows="6" :rules="`max:${CONTENT_LIMITS.max_caption_ending_length}`" :data-cy="`marketing-caption-ending-${channel.channel}`" />
              </li>
            </ul>
          </section>
          <section>
            <InputText v-model="form.website_url" :label="t('marketing.settings.website')" name="website_url" inputmode="url" placeholder="https://" data-cy="marketing-website-url" />
            <p class="mt-1 text-xs text-(--color-gray)">{{ t('marketing.settings.websiteHint') }}</p>
          </section>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" :disabled="loadingSettings" data-cy="marketing-settings-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MARKETING_CONTENT_ROLES } from '~/constants/roles'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const NOBODY = 'none'
const STAGE_DAY_KEYS: ContentStageDaysKey[] = ['idea', 'script', 'reel', 'video', 'carousel', 'photo', 'ready']

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { channelLabel, formatLabel, stageLabel } = useMarketingLabels()
const settingsStore = useMarketingSettingsStore()
const teamMembersStore = useTeamMembersStore()

const emptyForm = () => {
  const { settings } = settingsStore
  return {
    video_maker_id: settings.video_maker_id === null ? NOBODY : String(settings.video_maker_id),
    graphics_maker_id: settings.graphics_maker_id === null ? NOBODY : String(settings.graphics_maker_id),
    stage_days: { ...settings.stage_days },
    channels: settings.channels.map(channel => ({ ...channel, caption_ending: channel.caption_ending ?? '' })),
    website_url: settings.website_url ?? '',
  }
}
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss, markClean } = useModalForm(() => props.open, emptyForm)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// Always the saved copy: someone else may have changed it since.
const loadingSettings = ref(false)
watch(() => props.open, async (open) => {
  if (!open) return
  loadingSettings.value = true
  try {
    await settingsStore.fetch()
    Object.assign(form, emptyForm())
    await nextTick()
    markClean()
  } catch (err) {
    notifyApiError(err)
    emit('update:open', false)
  } finally {
    loadingSettings.value = false
  }
})

// Everyone who can be given a card, plus whoever is already set.
const makerOptions = (current: string): Select[] => {
  const options = teamMembersStore.optionsForRoles(MARKETING_CONTENT_ROLES).map(option => ({ label: option.label, value: String(option.value) }))
  const missing = current !== NOBODY && !options.some(option => option.value === current)
  return [
    { label: t('marketing.settings.nobody'), value: NOBODY },
    ...(missing ? [{ label: teamMembersStore.nameOrBlank(Number(current)) || `#${current}`, value: current }] : []),
    ...options,
  ]
}
const dayLabel = (key: ContentStageDaysKey) =>
  (key === 'idea' || key === 'script' || key === 'ready' ? stageLabel(key) : t('marketing.settings.making', { format: formatLabel(key) }))

const onSubmit = guard(async () => {
  const maker = (value: string) => (value === NOBODY ? null : Number(value))
  try {
    await settingsStore.save({
      video_maker_id: maker(form.video_maker_id),
      graphics_maker_id: maker(form.graphics_maker_id),
      stage_days: Object.fromEntries(STAGE_DAY_KEYS.map(key => [key, Number(form.stage_days[key])])) as MarketingSettings['stage_days'],
      channels: form.channels.map(channel => ({ ...channel, days_ahead: Number(channel.days_ahead), caption_ending: channel.caption_ending.trim() })),
      website_url: form.website_url.trim(),
    })
    success(t('marketing.settings.saved'))
    emit('update:open', false)
  } catch (err) {
    notifyApiError(err)
    showApiFieldErrors(err)
  }
})
</script>
