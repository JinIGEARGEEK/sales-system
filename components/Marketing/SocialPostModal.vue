<template>
  <!-- One post's results, typed in: a new post, or the numbers of a known
  one brought up to date. -->
  <UModal
    :open="open"
    :title="post ? t('marketing.postModal.editTitle') : t('marketing.postModal.addTitle')"
    :description="t('marketing.postModal.description')"
    :ui="{ content: 'max-w-2xl' }"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="form.title" class="sm:col-span-2" :label="t('marketing.postModal.title')" name="title" rules="required|max:300" data-cy="social-post-title" />
          <InputSelect v-model="form.channel" :options="channelOptions" :label="t('marketing.fields.channel')" name="channel" rules="required" />
          <InputSelect v-model="form.format" :options="formatOptions" :label="t('marketing.fields.format')" name="format" />
          <InputDatePicker v-model="form.posted_on" :label="t('marketing.postModal.postedOn')" name="posted_on" rules="required" />
          <InputText v-model="form.url" :label="t('marketing.postModal.url')" name="url" inputmode="url" placeholder="https://" />
          <InputText
            v-for="field in COUNTS"
            :key="field"
            v-model="form[field]"
            thousands
            :label="t(`marketing.fields.${field}`)"
            :name="field"
            :data-cy="`social-post-${field}`"
          />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.common.save')" :loading="loading" data-cy="social-post-save" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, post?: SocialPost | null, channel?: SocialChannel }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [payload: SocialPostPayload] }>()

const COUNTS = ['views', 'reach', 'likes', 'comments', 'saves', 'shares'] as const

const { t } = useI18n()
const { toDateInputValue } = useFormatter()
const { channelOptions, formatOptions } = useMarketingLabels()

const emptyForm = () => ({
  title: props.post?.title ?? '',
  channel: (props.post?.channel ?? props.channel ?? 'instagram') as string,
  format: (props.post?.format || 'reel') as string,
  posted_on: toDateOnly(props.post?.posted_on) ?? toDateInputValue(new Date()),
  url: props.post?.url ?? '',
  views: props.post?.views as number | undefined,
  reach: props.post?.reach as number | undefined,
  likes: props.post?.likes as number | undefined,
  comments: props.post?.comments as number | undefined,
  saves: props.post?.saves as number | undefined,
  shares: props.post?.shares as number | undefined,
})
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', showApiFieldErrors)

const onSubmit = guard(async () => {
  await submitAndClose({
    title: form.title.trim(),
    channel: form.channel as SocialChannel,
    format: form.format as ContentFormat,
    posted_on: form.posted_on,
    url: form.url.trim(),
    views: Number(form.views) || 0,
    reach: Number(form.reach) || 0,
    likes: Number(form.likes) || 0,
    comments: Number(form.comments) || 0,
    saves: Number(form.saves) || 0,
    shares: Number(form.shares) || 0,
  })
})
</script>
