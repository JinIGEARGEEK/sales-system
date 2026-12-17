<template>
  <div>
    <ContainerTemplate>
      <div class="mb-4 flex items-center justify-between">
        <CardTitle>{{ t('crm.deals.detail.attachmentsTitle') }}</CardTitle>
        <ButtonPrimary
          v-if="canManageAttachments"
          :label="t('crm.deals.detail.addAttachment')"
          icon="material-symbols:add"
          small
          @click="addAttachmentOpen = true"
        />
      </div>
      <CrmAttachmentList :attachments="dealAttachments" :loading="attachmentsLoading" @remove="onRemoveAttachment" />
    </ContainerTemplate>

    <CrmAddAttachmentModal
      v-model:open="addAttachmentOpen"
      @submit="onAddAttachment"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const route = useRoute()
const dealId = Number(route.params.id)

const { attachments: dealAttachments, loading: attachmentsLoading, addOpen: addAttachmentOpen, canManage: canManageAttachments, load: loadAttachments, onAdd: onAddAttachment, onRemove: onRemoveAttachment } = useRecordAttachments('deal', dealId, { addSuccess: 'crm.deals.detail.addAttachmentSuccess', removeSuccess: 'crm.deals.detail.removeAttachmentSuccess' })

onMounted(loadAttachments)
</script>
