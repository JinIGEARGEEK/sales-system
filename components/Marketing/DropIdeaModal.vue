<template>
  <!-- Why an idea isn't being made. Asked for the ideas Sales sent in: the
  sender gets the reason with the alert. -->
  <UModal :open="open" :title="t('marketing.drop.title', { count: cards.length }, cards.length)" :description="t('marketing.drop.description')" :ui="{ content: 'max-w-lg' }" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" class="flex flex-col gap-3" @submit="onSubmit">
        <p class="text-sm break-words text-(--color-dark-gray)">{{ cards.map(card => card.title).join(', ') }}</p>
        <div class="flex flex-wrap gap-2" role="group" :aria-label="t('marketing.drop.quick')">
          <UButton
            v-for="key in QUICK"
            :key="key"
            size="sm"
            class="rounded-full"
            :color="form.reason === t(`marketing.drop.reasons.${key}`) ? 'primary' : 'neutral'"
            variant="outline"
            :aria-pressed="form.reason === t(`marketing.drop.reasons.${key}`)"
            :label="t(`marketing.drop.reasons.${key}`)"
            :data-cy="`drop-reason-${key}`"
            @click="() => { form.reason = t(`marketing.drop.reasons.${key}`) }"
          />
        </div>
        <InputTextarea v-model="form.reason" :label="t('marketing.drop.reason')" name="drop_reason" rows="2" autoresize maxrows="6" :rules="`required|max:${CONTENT_LIMITS.max_reason_length}`" data-cy="drop-reason" />
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('marketing.common.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('marketing.card.drop')" :loading="loading" data-cy="drop-confirm" @click="validateThenSubmit(onSubmit)" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{ open: boolean, cards: ContentCard[] }>()
const emit = defineEmits<{ 'update:open': [value: boolean], submit: [reason: string] }>()

const QUICK = ['covered', 'offTopic', 'later', 'unclear'] as const

const { t } = useI18n()
const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, () => ({ reason: '' }))
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))
const submitAndClose = useAwaitableSubmit<[string]>(() => emit('update:open', false), 'submit', showApiFieldErrors)
const onSubmit = guard(async () => { await submitAndClose(form.reason.trim()) })
</script>
