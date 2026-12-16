<template>
  <UModal :open="open" :title="lane ? t('admin.pipelineConfig.teamBoardLanes.editTitle') : t('admin.pipelineConfig.teamBoardLanes.addTitle')" @update:open="onUpdateOpen">
    <template #body>
      <Form ref="formRef" @submit="onSubmit">
        <div class="grid grid-cols-1 gap-3">
          <InputText v-model="form.name" :label="t('admin.pipelineConfig.teamBoardLanes.name')" name="name" rules="required|max:25" data-cy="team-lane-name" />
          <InputText
            v-model="form.description"
            :label="t('admin.pipelineConfig.description')"
            :placeholder="t('admin.pipelineConfig.descriptionPlaceholder')"
            name="description"
            rules="max:100"
            data-cy="team-lane-description"
          />
          <!-- The lane's colour: a small palette (an API 422 on color shows here). -->
          <div class="flex flex-col gap-1.5">
            <span class="text-sm">{{ t('admin.pipelineConfig.teamBoardLanes.color') }}</span>
            <div class="flex flex-wrap gap-2" role="radiogroup" :aria-label="t('admin.pipelineConfig.teamBoardLanes.color')">
              <button
                v-for="color in palette"
                :key="color"
                type="button"
                role="radio"
                :aria-checked="form.color.toLowerCase() === color.toLowerCase()"
                :aria-label="t('admin.pipelineConfig.teamBoardLanes.colorOption', { color })"
                class="size-7 cursor-pointer rounded-full ring-offset-2 transition focus-visible:outline-2 focus-visible:outline-(--color-primary)"
                :class="form.color.toLowerCase() === color.toLowerCase() ? 'ring-2 ring-(--color-black)' : 'ring-1 ring-black/10'"
                :style="{ backgroundColor: color }"
                data-cy="team-lane-color"
                @click="form.color = color"
              />
            </div>
          </div>
          <UCheckbox v-model="form.is_done" :label="t('admin.pipelineConfig.teamBoardLanes.isDone')" data-cy="team-lane-is-done" />
          <UCheckbox v-if="lane" v-model="form.is_active" :label="t('admin.pipelineConfig.stages.isActive')" data-cy="team-lane-is-active" />
        </div>
      </Form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-3">
        <ButtonPrimary :label="t('admin.pipelineConfig.cancel')" cancel @click="onUpdateOpen(false)" />
        <ButtonPrimary :label="t('admin.pipelineConfig.save')" :loading="loading" data-cy="team-lane-save" @click="onSave" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps<{
  open: boolean
  // Passing an existing lane switches this into edit mode.
  lane?: TeamBoardLane | null
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  submit: [payload: TeamBoardLaneUpdatePayload]
}>()

// The swatches, plus the lane's own colour when it isn't one of them.
const palette = computed(() => {
  const own = props.lane?.color
  return own && !TEAM_BOARD_LANE_PALETTE.some(color => color.toLowerCase() === own.toLowerCase())
    ? [...TEAM_BOARD_LANE_PALETTE, own]
    : TEAM_BOARD_LANE_PALETTE
})

const emptyForm = () => ({
  name: props.lane?.name ?? '',
  description: props.lane?.description ?? '',
  color: laneColorOrDefault(props.lane?.color),
  is_done: props.lane?.is_done ?? false,
  is_active: props.lane?.is_active ?? true,
})

const { form, formRef, validateThenSubmit, showApiFieldErrors, loading, guard, guardDismiss } = useModalForm(() => props.open, emptyForm)

const onUpdateOpen = guardDismiss((value: boolean) => emit('update:open', value))

const submitAndClose = useAwaitableSubmit(() => onUpdateOpen(false), 'submit', err => showApiFieldErrors(err))
const onSubmit = guard(async () => {
  await submitAndClose({
    name: form.name.trim(),
    description: form.description.trim(),
    color: form.color,
    is_done: form.is_done,
    is_active: form.is_active,
  })
})

const onSave = () => validateThenSubmit(onSubmit)
</script>
