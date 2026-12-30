<template>
  <!-- A posted post's numbers, typed in once: Analytics, the hook library and
  the Overview read the same ones. Asks for the post's link too while it has
  none, so Sales can share it. -->
  <Form class="flex flex-col gap-2 rounded-md bg-(--color-light-gray-1) p-3" :data-cy="`post-results-form-${post.channel}`" @submit="save">
    <p class="text-xs text-(--color-dark-gray)">{{ t('marketing.postResults.description', { channel: channelLabel(post.channel) }) }}</p>
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <InputText
        v-for="field in COUNTS"
        :key="field"
        v-model="form[field]"
        thousands
        size="sm"
        :label="t(`marketing.fields.${field}`)"
        :name="field"
        :rules="field === 'views' ? 'required' : ''"
        :data-cy="`post-results-${field}`"
      />
    </div>
    <InputText v-if="!post.post_url" v-model="form.post_url" size="sm" :label="t('marketing.posts.url')" name="post_url" inputmode="url" placeholder="https://" />
    <div class="flex justify-end gap-2">
      <UButton size="sm" color="neutral" variant="ghost" :label="t('marketing.common.cancel')" @click="emit('cancel')" />
      <UButton size="sm" type="submit" :loading="saving" :label="t('marketing.postResults.save')" :data-cy="`post-results-save-${post.channel}`" />
    </div>
  </Form>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { SubmissionHandler } from 'vee-validate'

const props = defineProps<{ post: ContentPost }>()
const emit = defineEmits<{ saved: [], cancel: [] }>()

const COUNTS: SocialPostCount[] = ['views', 'reach', 'likes', 'comments', 'saves', 'shares']

const { t } = useI18n()
const { success } = useNotify()
const showFormErrors = useApiFormErrors()
const { channelLabel } = useMarketingLabels()
const contentStore = useMarketingContentStore()

const form = reactive({
  ...Object.fromEntries(COUNTS.map(field => [field, props.post.results?.[field]])) as Record<SocialPostCount, number | undefined>,
  post_url: '',
})
const saving = ref(false)
const save: SubmissionHandler = async (values, { setErrors }) => {
  if (saving.value) return
  saving.value = true
  try {
    await contentStore.saveResults(props.post.id, {
      ...Object.fromEntries(COUNTS.map(field => [field, Number(form[field]) || 0])),
      ...(form.post_url.trim() ? { post_url: form.post_url.trim() } : {}),
    })
    success(t('marketing.postResults.saved'))
    emit('saved')
  } catch (err) {
    showFormErrors(err, setErrors, values)
  } finally {
    saving.value = false
  }
}
</script>
