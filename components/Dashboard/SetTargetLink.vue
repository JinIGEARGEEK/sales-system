<template>
  <!-- Under a "No target set" KPI: Admins (the only role that can open
  Pipeline Config) get a link to where the goal and quarterly targets are
  set; everyone else is told who sets them. -->
  <NuxtLink
    v-if="canSetTargets"
    to="/admin/pipeline-config?tab=revenue"
    class="text-(--color-primary) underline underline-offset-2 hover:no-underline"
    data-cy="dashboard-set-target-link"
  >
    {{ t('crm.dashboard.setTarget') }}
  </NuxtLink>
  <span v-else class="text-(--color-gray)">{{ t('crm.dashboard.targetSetByAdmin') }}</span>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { hasRole } = useRole()
const canSetTargets = computed(() => hasRole('Admin'))
</script>
