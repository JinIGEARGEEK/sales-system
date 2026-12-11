<template>
  <!-- "Keep this deal moving": opened by the Deals board before an open deal
  moves forward when it has no expected close date or no open task. Asks only
  for what's missing. Save does the move, then the close date, then the task
  (the page's @submit); Cancel (or closing) moves nothing. -->
  <UModal
    :open="open"
    :title="t('crm.deals.index.followUp.title')"
    :description="stage ? t('crm.deals.index.followUp.description', { title: deal?.title ?? '', stage }) : undefined"
    data-cy="deal-follow-up-modal"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef">
        <div class="flex flex-col gap-4">
          <div v-if="needs?.askCloseDate" class="flex flex-col gap-2">
            <InputDatePicker
              v-model="form.expected_close_date"
              :label="t('crm.deals.index.followUp.closeDate')"
              name="expected_close_date"
              :rules="needs.closeDateRequired ? 'required' : ''"
              data-cy="follow-up-close-date"
            />
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs text-(--color-gray)">{{ t('crm.deals.index.followUp.quickPick') }}</span>
              <UButton
                v-for="pick in closeDatePicks"
                :key="pick.key"
                size="xs"
                color="neutral"
                variant="outline"
                :label="pick.label"
                :data-cy="`follow-up-close-${pick.key}`"
                @click="() => { form.expected_close_date = pick.value }"
              />
            </div>
            <p class="text-xs text-(--color-gray)">
              {{ needs.closeDateRequired ? t('crm.deals.index.followUp.closeDateRequiredHint') : t('crm.deals.index.followUp.closeDateOptionalHint') }}
            </p>
          </div>

          <div v-if="needs?.askNextStep" class="flex flex-col gap-3">
            <p class="text-sm font-medium">{{ t('crm.deals.index.followUp.nextStep') }}</p>
            <InputText
              v-model="form.task_title"
              :label="t('crm.deals.index.followUp.taskTitle')"
              :placeholder="t('crm.deals.index.followUp.taskTitlePlaceholder')"
              name="task_title"
              data-cy="follow-up-task-title"
            />
            <InputDatePicker
              v-model="form.task_due_date"
              :label="t('crm.deals.index.followUp.taskDue')"
              name="task_due_date"
              :rules="form.task_title.trim() ? 'required' : ''"
              data-cy="follow-up-task-due"
            />
            <p class="text-xs text-(--color-gray)">{{ t('crm.deals.index.followUp.nextStepHint') }}</p>
          </div>
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary :label="t('crm.deals.index.followUp.cancel')" cancel data-cy="follow-up-cancel" @click="onUpdateOpen(false)" />
        <ButtonPrimary
          :label="t('crm.deals.index.followUp.save', { stage: stage ?? '' })"
          :loading="loading"
          :loading-auto="false"
          data-cy="follow-up-save"
          @click="onSave"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { DealFollowUpNeeds, DealFollowUpSubmit } from '~/composables/utils/useDealPipelineInsights'

const props = defineProps<{
  open: boolean
  deal: Pick<Deal, 'title'> | null | undefined
  // The open stage it's moving to.
  stage: string | null | undefined
  needs: DealFollowUpNeeds | null | undefined
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: DealFollowUpSubmit]
}>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()

const emptyForm = () => ({
  expected_close_date: '',
  task_title: '',
  // A next step a couple of days out; only sent when a title is typed.
  task_due_date: toDateInputValue(addDays(new Date(), 2)),
})

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

// One-click close dates: two weeks out, 30 days out, the end of this month.
const closeDatePicks = computed(() => {
  const today = new Date()
  return [
    { key: '2w', label: t('crm.deals.index.followUp.pickTwoWeeks'), value: toDateInputValue(addDays(today, 14)) },
    { key: '30d', label: t('crm.deals.index.followUp.pickThirtyDays'), value: toDateInputValue(addDays(today, 30)) },
    { key: 'eom', label: t('crm.deals.index.followUp.pickEndOfMonth'), value: toDateInputValue(new Date(today.getFullYear(), today.getMonth() + 1, 0)) },
  ]
})

// Save spins until the page's handler (move + close date + task) resolves;
// a `false` (the move failed, already toasted) keeps the dialog open.
const submitAndClose = useAwaitableSubmit<[DealFollowUpSubmit]>(() => onUpdateOpen(false))
const onSubmit = guard(async () => {
  const title = form.task_title.trim()
  await submitAndClose({
    expected_close_date: props.needs?.askCloseDate && form.expected_close_date ? form.expected_close_date : null,
    task: props.needs?.askNextStep && title && form.task_due_date ? { title, due_date: form.task_due_date } : null,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
