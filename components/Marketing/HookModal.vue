<template>
  <!-- A first line worth keeping, from anywhere. -->
  <UModal :open="open" :title="t('marketing.hooks.modal.title')" :description="t('marketing.hooks.modal.description')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="flex flex-col gap-3">
          <InputTextarea v-model="form.text" :label="t('marketing.hooks.modal.text')" name="text" rows="3" :rules="`required|max:${CONTENT_LIMITS.max_hook_length}`" data-cy="hook-text" />
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <InputSelect v-model="form.channel" :options="options" :label="t('marketing.fields.channel')" name="channel" />
            <InputText v-model="form.views" thousands :label="t('marketing.hooks.modal.views')" name="views" />
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" data-cy="hook-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: MarketingHookPayload] }>()

const ANY = 'any'
const { t } = useI18n()
const { channelOptions } = useMarketingLabels()
const options = computed<Select[]>(() => [{ label: t('marketing.hooks.anyChannel'), value: ANY }, ...channelOptions.value])

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({ text: '', channel: ANY as string, views: undefined as number | undefined }))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[MarketingHookPayload]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => {
  await submitAndClose({ text: form.text.trim(), channel: form.channel === ANY ? '' : form.channel as SocialChannel, views: Number(form.views) || 0 })
})
</script>
