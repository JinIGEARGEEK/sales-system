<template>
  <!-- One channel's totals for one day. A day already recorded starts from
  its numbers; a box left empty keeps what is stored. -->
  <UModal
    :open="open"
    :title="t('marketing.statModal.title')"
    :description="t('marketing.statModal.description')"
    :ui="{ content: 'max-w-2xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputSelect v-model="form.channel" :options="channelOptions" :label="t('marketing.fields.channel')" name="channel" rules="required" data-cy="social-stat-channel" />
          <InputDatePicker v-model="form.day" :label="t('marketing.fields.day')" name="day" rules="required|not_future_date" data-cy="social-stat-day" />
          <InputText
            v-for="field in COUNTS"
            :key="field"
            v-model="form[field]"
            thousands
            :label="t(`marketing.fields.${field}`)"
            :name="field"
            :data-cy="`social-stat-${field}`"
          />
        </div>
      </Form>
      <p v-if="recorded" class="mt-3 text-xs text-(--color-gray)" data-cy="social-stat-recorded">{{ t('marketing.statModal.recorded') }}</p>
    </template>
    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <ButtonPrimary v-if="recorded" :label="t('marketing.statModal.delete')" color="error" outline data-cy="social-stat-delete" @click="onDelete" />
        <span v-else />
        <div class="flex gap-3">
          <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
          <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" data-cy="social-stat-save" @click="validateThenSubmit(onSubmit)" />
        </div>
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, channel?: SocialChannel }>()
const emit = defineEmits<{ 'update:open': [value: boolean], saved: [] }>()

const COUNTS = ['views', 'reach', 'engagements', 'shares', 'new_followers', 'followers'] as const
type CountField = typeof COUNTS[number]

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const { toDateInputValue } = useFormatter()
const { channelOptions } = useMarketingLabels()
const resultsStore = useMarketingResultsStore()

// Yesterday: the last full day, which is what a platform shows in full.
const emptyForm = () => ({
  channel: (props.channel ?? 'instagram') as string,
  day: toDateInputValue(addDays(new Date(), -1)),
  ...Object.fromEntries(COUNTS.map(field => [field, undefined])) as Record<CountField, number | undefined>,
})
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss, markClean } = useModalForm(() => props.open, emptyForm)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const stats = ref<SocialDailyStat[]>([])
const recorded = computed(() => stats.value.find(stat => stat.channel === form.channel && stat.day === form.day))
const prefill = () => {
  for (const field of COUNTS) form[field] = recorded.value?.[field] ?? undefined
}
watch(() => [props.open, form.channel] as const, async ([open, channel]) => {
  if (!open) return
  stats.value = await resultsStore.fetchStats(channel as SocialChannel).catch(() => [])
  prefill()
  markClean()
})
watch(() => form.day, prefill)

const onSubmit = guard(async () => {
  const counts = Object.fromEntries(COUNTS.filter(field => typeof form[field] === 'number').map(field => [field, form[field]]))
  try {
    await resultsStore.saveStat({ channel: form.channel as SocialChannel, day: form.day, ...counts })
    success(t('marketing.statModal.saved'))
    markClean()
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    notifyApiError(err)
    showApiFieldErrors(err)
  }
})

const onDelete = async () => {
  if (!recorded.value) return
  try {
    await resultsStore.removeStat(recorded.value.id)
    success(t('marketing.statModal.deleted'))
    markClean()
    emit('saved')
    emit('update:open', false)
  } catch (err) {
    notifyApiError(err)
  }
}
</script>
