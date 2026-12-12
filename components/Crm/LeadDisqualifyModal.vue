<template>
  <!-- Opened through useOverlay by useLeadStatusMove when a Lead moves into
       the Disqualified-flagged status. Resolves `close` with the picked
       reason; Cancel, Esc or an outside click resolve undefined, and then
       nothing moves. -->
  <UModal
    :title="t('crm.leads.disqualify.title')"
    :description="t('crm.leads.disqualify.description', { name, status })"
  >
    <template #body>
      <InputSelect
        v-model="reason"
        :options="options"
        :label="t('crm.leads.disqualify.label')"
        :placeholder="t('crm.leads.disqualify.placeholder')"
        name="disqualified_reason"
        data-cy="lead-disqualify-reason"
      />
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-3">
        <ButtonPrimary :label="t('crm.leads.disqualify.cancel')" cancel data-cy="lead-disqualify-cancel" @click="emit('close')" />
        <ButtonPrimary
          color="error"
          :label="t('crm.leads.disqualify.confirm')"
          :disabled="!reason"
          data-cy="lead-disqualify-confirm"
          @click="onConfirm"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{
  name: string
  status: string
}>()

const emit = defineEmits<{ close: [reason?: LeadDisqualifyReason] }>()

const { t } = useI18n()
const { options } = useLeadDisqualifyReasons()
const reason = ref('')

const onConfirm = () => {
  if (isLeadDisqualifyReason(reason.value)) emit('close', reason.value)
}
</script>
