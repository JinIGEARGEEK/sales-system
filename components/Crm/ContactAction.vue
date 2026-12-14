<template>
  <!-- One-click contact beside a field's label: call a phone number, email
       an address, or open a LINE chat. Renders nothing until the value
       looks usable, so an empty or half-typed field shows no dead button. -->
  <UTooltip v-if="href" :text="label">
    <UButton
      :href="href"
      :target="kind === 'line' ? '_blank' : undefined"
      :rel="kind === 'line' ? 'noopener' : undefined"
      :icon="ICONS[kind]"
      :aria-label="label"
      color="neutral"
      variant="ghost"
      size="xs"
      class="-my-1 text-(--color-primary)"
      :data-cy="placement === 'header' ? `header-contact-action-${kind}` : `contact-action-${kind}`"
      @click="emit('used', kind)"
    />
  </UTooltip>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ContactKind } from '~/composables/utils/useContactHref'

const props = defineProps<{
  kind: ContactKind
  value: string | null | undefined
  // 'header': the record header's copy (its own data-cy, so the form label's
  // button stays the one a test or a tour finds as contact-action-*).
  placement?: 'header'
}>()

// After the link opened the call/email/chat: the Lead page offers to log it.
const emit = defineEmits<{ used: [kind: ContactKind] }>()

const { t } = useI18n()

const ICONS: Record<ContactKind, string> = {
  phone: 'material-symbols:call-outline',
  email: 'material-symbols:mail-outline',
  line: 'material-symbols:chat-outline',
}

const href = computed(() => contactHref(props.kind, props.value))
const label = computed(() => t(`crm.components.contactAction.${props.kind}`))
</script>

