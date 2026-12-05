<template>
  <!-- Adds a Contact to a Company without leaving the page: a new Deal
       needs a Primary Contact, and a newly added Company has none yet.
       Name, email and phone only; the rest is on the Contact page. -->
  <UModal
    :open="open"
    :title="t('crm.components.quickAddContact.title')"
    :description="companyName || t('crm.components.quickAddContact.description')"
    @update:open="onUpdateOpen"
  >
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2" data-cy="quick-add-contact">
          <div class="sm:col-span-2">
            <InputText v-model="form.name" :label="t('crm.components.quickAddContact.name')" name="name" rules="required" data-cy="quick-add-contact-name" />
          </div>
          <InputText v-model="form.email" :label="t('crm.components.quickAddContact.email')" name="email" rules="email" />
          <InputText v-model="form.phone" :label="t('crm.components.quickAddContact.phone')" name="phone" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="ml-auto flex gap-3">
        <ButtonPrimary :label="t('crm.components.quickAddContact.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary
          :label="t('crm.components.quickAddContact.save')"
          :loading="loading"
          data-cy="quick-add-contact-save"
          @click="validateThenSubmit(onSubmit)"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  open: boolean
  companyId: number | null
  companyName?: string
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  // The new Contact, after the success toast.
  saved: [contact: Contact]
}>()

const { t } = useI18n()
const { success } = useNotify()
const { notifyApiError } = useApiErrorNotifier()
const showFormErrors = useApiFormErrors()
const contactsStore = useContactsStore()

const { form, formRef, validateThenSubmit, loading, guard, guardDismiss, markClean } = useModalForm(
  () => props.open,
  () => ({ name: '', email: '', phone: '' }),
)
const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const onSubmit = guard(async () => {
  if (!props.companyId) return
  try {
    const created = await contactsStore.add({
      name: form.name.trim(),
      company_id: props.companyId,
      role_title: '',
      email: form.email.trim(),
      phone: form.phone.trim(),
      line_id: null,
      tags: [],
      status: 'active',
      is_primary: false,
      created_at: new Date(),
    })
    success(t('crm.components.quickAddContact.success'))
    markClean()
    emit('saved', created)
    emit('update:open', false)
  } catch (err) {
    if (formRef.value) showFormErrors(err, formRef.value.setErrors, formRef.value.getValues())
    else notifyApiError(err)
  }
})
</script>
