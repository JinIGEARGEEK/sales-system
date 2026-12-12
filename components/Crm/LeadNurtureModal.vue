<template>
  <!-- Opened through useOverlay by useLeadStatusMove when a Lead moves into a
       parked status (Nurturing: no project now, maybe later). Offers a
       reminder task so the Lead comes back to someone; on by default, and
       "Move" without it is one untick away. Resolves `close` with
       `{ revisit }` (null = no task), or undefined when cancelled. -->
  <UModal
    :title="t('crm.leads.nurture.title', { name })"
    :description="t('crm.leads.nurture.description', { status })"
  >
    <template #body>
      <Form ref="formRef" class="flex flex-col gap-3" data-cy="lead-nurture-form">
        <UCheckbox v-model="remind" :label="t('crm.leads.nurture.remind')" data-cy="lead-nurture-remind" />
        <div v-if="remind" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <InputText v-model="title" :label="t('crm.leads.nurture.taskTitle')" name="revisit_title" rules="required" data-cy="lead-nurture-title" />
          <InputDatePicker v-model="dueDate" :label="t('crm.leads.nurture.dueDate')" name="revisit_due_date" rules="required" data-cy="lead-nurture-due" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary :label="t('crm.leads.nurture.cancel')" cancel data-cy="lead-nurture-cancel" @click="emit('close')" />
        <ButtonPrimary
          :label="remind ? t('crm.leads.nurture.confirmWithTask') : t('crm.leads.nurture.confirm')"
          data-cy="lead-nurture-confirm"
          @click="onConfirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { LeadRevisit } from '~/composables/utils/useLeadStatusMove'

const props = defineProps<{
  name: string
  status: string
}>()

const emit = defineEmits<{ close: [answer?: { revisit: LeadRevisit | null }] }>()

const { t } = useI18n()
const { toDateInputValue } = useFormatter()

// Three months out by default: long enough to be "later", short enough that
// the Lead isn't forgotten.
const remind = ref(true)
const title = ref(t('crm.leads.nurture.defaultTaskTitle', { name: props.name }))
const dueDate = ref(toDateInputValue(addMonths(new Date(), 3)))
const formRef = ref<{ validate: () => Promise<{ valid: boolean }> } | null>(null)

const onConfirm = async () => {
  if (!remind.value) {
    emit('close', { revisit: null })
    return
  }
  if (!(await formRef.value?.validate())?.valid) return
  emit('close', { revisit: { title: title.value.trim(), due_date: dateOnlyToLocalNoon(dueDate.value) } })
}
</script>
