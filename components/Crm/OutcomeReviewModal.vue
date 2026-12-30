<template>
  <!-- Deal Outcome Factors pop-up, opened through useOutcomePrompt when a
       Deal moves to Won/Lost or a Lead to Qualified/Disqualified (the Kanban
       boards, the Deal stepper, the Lead status controls, the Overview
       Pipeline panel). Replaces the old Lost-reason and Disqualify-reason
       pop-ups: it doubles as the confirmation. Resolves `close` with the
       review to send along with the move, and the date to check back with a
       Deal lost over timing or budget (null = no reminder); Cancel, Esc or an
       outside click resolve undefined, and then nothing moves. -->
  <UModal
    :title="t(`crm.outcome.modal.title.${result}`)"
    :description="t('crm.outcome.modal.description', { name, stage })"
    :ui="{ content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <Form ref="formRef" data-cy="outcome-modal-form" @submit.prevent>
        <CrmOutcomeReviewFields v-model="form" :result="result" collapsible />
        <!-- Lost over timing or budget: worth another try later, so offer
             the reminder a parked Lead gets. -->
        <div v-if="offersCheckBack" class="mt-4 flex flex-col gap-2 rounded-lg border border-(--color-light-gray-2) p-3" data-cy="outcome-check-back">
          <UCheckbox
            v-model="remind"
            :label="t('crm.outcome.checkBack.remind')"
            :description="t('crm.outcome.checkBack.hint')"
            data-cy="outcome-check-back-toggle"
          />
          <InputDatePicker
            v-if="remind"
            v-model="checkBackDate"
            :label="t('crm.outcome.checkBack.dueDate')"
            name="check_back_date"
            rules="required"
            class="sm:max-w-60"
            data-cy="outcome-check-back-date"
          />
        </div>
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
import type { OutcomePromptAnswer } from '~/composables/utils/useOutcomePrompt'

const props = defineProps<{
  result: OutcomeResult
  // The record's name and the stage/status it's moving to, for the copy.
  name: string
  stage: string
}>()

const emit = defineEmits<{ close: [answer?: OutcomePromptAnswer] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()

const form = ref<OutcomeReviewInput>(emptyOutcomeReview(toDateInputValue(new Date())))
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)

const offersCheckBack = computed(() => isCheckBackLoss(props.result, form.value.primary_reason))
const remind = ref(true)
const checkBackDate = ref(toDateInputValue(addMonths(new Date(), CHECK_BACK_MONTHS)))

const onConfirm = async () => {
  if (!(await formRef.value?.validate())?.valid) return
  emit('close', {
    review: outcomeReviewPayload(form.value, props.result),
    checkBackDate: offersCheckBack.value && remind.value ? checkBackDate.value : null,
  })
}
</script>
