<template>
  <!-- How many people one campaign run may take (AppSettings
  campaign_max_targets, 1 to 5000). The New Campaign wizard loads and offers
  up to this many; the API refuses a bigger run. -->
  <UCard class="mt-4" :ui="GLASS_PANEL_UI" data-cy="campaign-limit-card">
    <template #header>
      <h3 class="flex items-center gap-2 text-base font-medium">
        <UIcon name="material-symbols:campaign-outline" class="size-5 text-(--color-gray)" />
        {{ t('admin.pipelineConfig.campaignLimit.heading') }}
      </h3>
    </template>
    <Form class="flex flex-wrap items-end gap-3" @submit="onSave">
      <div class="w-40">
        <InputText
          v-model.number="limit"
          type="number"
          :label="t('admin.pipelineConfig.campaignLimit.label')"
          name="campaign_max_targets"
          :rules="limitRules"
          data-cy="campaign-limit-input"
        />
      </div>
      <ButtonPrimary
        type="submit"
        small
        fit-content
        :label="t('admin.pipelineConfig.campaignLimit.save')"
        :loading="saving"
        :disabled="!appSettings || limit === appSettings.campaign_max_targets"
        data-cy="campaign-limit-save"
      />
    </Form>
    <p class="mt-2 text-xs text-(--color-gray)">{{ t('admin.pipelineConfig.campaignLimit.help') }}</p>
  </UCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { GLASS_PANEL_UI } from '~/constants/ui'

const { t } = useI18n()
const { success, error } = useNotify()
const appSettingsStore = useAppSettingsStore()
const { settings: appSettings } = storeToRefs(appSettingsStore)

const limit = ref<number>(appSettings.value?.campaign_max_targets ?? CAMPAIGN_MAX_TARGETS)
const limitRules = `required|integer|min_value:${CAMPAIGN_MAX_TARGETS_RANGE.min}|max_value:${CAMPAIGN_MAX_TARGETS_RANGE.max}`
watch(() => appSettings.value?.campaign_max_targets, (value) => { if (value) limit.value = value })

const saving = ref(false)
const onSave = async () => {
  const current = appSettings.value
  if (!current) return
  saving.value = true
  try {
    // The settings PATCH always requires the two revenue figures.
    await appSettingsStore.update({
      quarterly_sales_target: current.quarterly_sales_target,
      annual_revenue_goal: current.annual_revenue_goal,
      campaign_max_targets: limit.value,
    })
    success(t('admin.pipelineConfig.campaignLimit.saveSuccess'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    saving.value = false
  }
}
</script>
