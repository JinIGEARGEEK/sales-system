<template>
  <!-- A competitor as the team last saw it. Each saved follower count is
  kept by day, which is what the weekly change is worked out from. -->
  <UModal :open="open" :title="t(competitor ? 'marketing.competitors.modal.editTitle' : 'marketing.competitors.modal.addTitle')" :description="t('marketing.competitors.modal.description')" :ui="{ content: 'max-w-2xl' }" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="form.name" :label="t('marketing.competitors.name')" name="name" rules="required|max:200" data-cy="competitor-name" />
          <InputSelect v-model="form.channel" :options="channelOptions" :label="t('marketing.fields.channel')" name="channel" rules="required" />
          <InputText v-model="form.handle" :label="t('marketing.competitors.handle')" name="handle" rules="max:200" />
          <InputText v-model="form.url" :label="t('marketing.competitors.url')" name="url" inputmode="url" placeholder="https://" />
          <InputText v-model="form.followers" thousands :label="t('marketing.fields.followers')" name="followers" data-cy="competitor-followers" />
          <InputDatePicker v-model="form.checked_on" :label="t('marketing.competitors.checkedOn')" name="checked_on" rules="not_future_date" />
          <InputTextarea v-model="form.note" class="sm:col-span-2" :label="t('marketing.competitors.note')" name="note" rows="3" autoresize maxrows="8" rules="max:2000" />
          <InputTextarea v-model="form.best_hook" class="sm:col-span-2" :label="t('marketing.competitors.bestHook')" name="best_hook" rows="2" :rules="`max:${CONTENT_LIMITS.max_hook_length}`" />
          <InputText v-model="form.best_hook_views" thousands :label="t('marketing.competitors.bestHookViews')" name="best_hook_views" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" data-cy="competitor-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, competitor?: MarketingCompetitor | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: MarketingCompetitorPayload] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()
const { channelOptions } = useMarketingLabels()

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({
  name: props.competitor?.name ?? '',
  channel: (props.competitor?.channel ?? 'instagram') as string,
  handle: props.competitor?.handle ?? '',
  url: props.competitor?.url ?? '',
  followers: props.competitor?.followers as number | undefined,
  // Opened to update the count, so the day defaults to today.
  checked_on: toDateInputValue(new Date()),
  note: props.competitor?.note ?? '',
  best_hook: props.competitor?.best_hook ?? '',
  best_hook_views: props.competitor?.best_hook_views as number | undefined,
}))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[MarketingCompetitorPayload]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({
    name: form.name.trim(),
    channel: form.channel as SocialChannel,
    handle: form.handle.trim(),
    url: form.url.trim(),
    followers: Number(form.followers) || 0,
    checked_on: form.checked_on || null,
    note: form.note.trim(),
    best_hook: form.best_hook.trim(),
    best_hook_views: Number(form.best_hook_views) || 0,
  })
})
</script>
