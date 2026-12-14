<template>
  <!-- Deal Outcome Factors pop-up, opened through useOutcomePrompt when a
       Deal moves to Won/Lost or a Lead to Qualified/Disqualified (the Kanban
       boards, the Deal stepper, the Lead status controls, the Overview
       Pipeline panel). Replaces the old Lost-reason and Disqualify-reason
       pop-ups: it doubles as the confirmation. Resolves `close` with the
       review to send along with the move; Cancel, Esc or an outside click
       resolve undefined, and then nothing moves. -->
  <UModal
    :title="t(`crm.outcome.modal.title.${result}`)"
    :description="t('crm.outcome.modal.description', { name, stage })"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <Form ref="formRef" data-cy="outcome-modal-form" @submit.prevent>
        <CrmOutcomeReviewFields v-model="form" :result="result" collapsible />
      </Form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary :label="t('crm.outcome.modal.cancel')" cancel data-cy="outcome-modal-cancel" @click="emit('close')" />
        <ButtonPrimary
          :color="result === 'lost' || result === 'disqualified' ? 'error' : 'primary'"
          :label="t(`crm.outcome.modal.confirm.${result}`)"
          data-cy="outcome-modal-confirm"
          @click="onConfirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  result: OutcomeResult
  // The record's name and the stage/status it's moving to, for the copy.
  name: string
  stage: string
}>()

const emit = defineEmits<{ close: [review?: OutcomeReviewInput] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()

const form = ref<OutcomeReviewInput>(emptyOutcomeReview(toDateInputValue(new Date())))
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)

const onConfirm = async () => {
  if (!(await formRef.value?.validate())?.valid) return
  emit('close', outcomeReviewPayload(form.value, props.result))
}
</script>
