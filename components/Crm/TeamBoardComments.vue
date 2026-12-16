<template>
  <!-- A Team Board card's comments, oldest first, with an @mention composer.
  Authors edit their own; the author or a manager deletes. -->
  <div class="flex flex-col gap-4" data-cy="team-card-comments">
    <Form ref="composerRef" class="flex flex-col gap-2" @submit="post">
      <CrmMentionTextarea
        v-model="draft"
        name="comment_body"
        rows="3"
        :placeholder="t('crm.teamBoard.comments.placeholder')"
        data-cy="team-card-comment-input"
      />
      <div class="flex justify-end">
        <ButtonPrimary
          :label="t('crm.teamBoard.comments.post')"
          small
          fit-content
          :disabled="!draft.trim()"
          :loading="posting"
          data-cy="team-card-comment-post"
          @click="post"
        />
      </div>
    </Form>

    <div v-if="loading" class="flex flex-col gap-2">
      <USkeleton v-for="n in 2" :key="n" class="h-14 w-full" />
    </div>
    <p v-else-if="loadFailed" class="py-4 text-center text-sm text-(--color-gray)">
      {{ t('crm.teamBoard.comments.loadError') }}
      <UButton size="xs" variant="link" :label="t('global.retry')" @click="load" />
    </p>
    <p v-else-if="comments.length === 0" class="py-4 text-center text-sm text-(--color-gray)">{{ t('crm.teamBoard.comments.empty') }}</p>
    <ul v-else class="flex flex-col gap-3">
      <li v-for="comment in comments" :key="comment.id" class="rounded-lg border border-(--color-light-gray-2) p-3" data-cy="team-card-comment">
        <div class="mb-1 flex items-center justify-between gap-2 text-xs text-(--color-gray)">
          <span>
            <span class="text-sm font-medium text-(--color-black)">{{ authorName(comment.author_id) }}</span>
            · {{ dateTimeFormat(comment.created_at.toISOString()) }}
            <template v-if="comment.updated_at.getTime() - comment.created_at.getTime() > 1000"> · {{ t('crm.teamBoard.comments.editedTag') }}</template>
          </span>
          <span class="flex shrink-0 items-center">
            <UButton
              v-if="canEditTeamBoardComment(comment, userStore.id)"
              icon="material-symbols:edit-outline"
              color="neutral"
              variant="ghost"
              size="xs"
              :aria-label="t('crm.teamBoard.comments.edit')"
              data-cy="team-card-comment-edit"
              @click="startEdit(comment)"
            />
            <UButton
              v-if="canDeleteTeamBoardComment(comment, userStore.id, hasRole(...MANAGER_ROLES))"
              icon="material-symbols:delete-outline"
              color="error"
              variant="ghost"
              size="xs"
              :aria-label="t('crm.teamBoard.comments.delete')"
              data-cy="team-card-comment-delete"
              @click="requestDelete(comment)"
            />
          </span>
        </div>
        <div v-if="editingId === comment.id" class="flex flex-col gap-2">
          <CrmMentionTextarea v-model="editDraft" name="comment_edit" rows="3" data-cy="team-card-comment-edit-input" />
          <div class="flex justify-end gap-2">
            <ButtonPrimary :label="t('crm.teamBoard.comments.cancel')" cancel small fit-content @click="editingId = null" />
            <ButtonPrimary :label="t('crm.teamBoard.comments.save')" small fit-content :disabled="!editDraft.trim()" :loading="savingEdit" data-cy="team-card-comment-save" @click="saveEdit(comment)" />
          </div>
        </div>
        <p v-else class="text-sm break-words whitespace-pre-wrap" data-cy="team-card-comment-body">
          <CrmMentionText :text="comment.body" :mentioned-user-ids="comment.mentioned_user_ids" />
        </p>
      </li>
    </ul>

    <CrmConfirmDeleteModal
      v-model:open="deleteOpen"
      :title="t('crm.teamBoard.comments.confirmDeleteTitle')"
      :body="t('crm.teamBoard.comments.confirmDeleteBody')"
      @confirm="confirmDelete"
    />
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { MANAGER_ROLES } from '~/constants/roles'

const props = defineProps<{ cardId: number }>()

const { t } = useI18n()
const { success, error } = useNotify()
const { dateTimeFormat } = useFormatter()
const { hasRole } = useRole()
const userStore = useUserStore()
const teamMembersStore = useTeamMembersStore()
const teamBoardStore = useTeamBoardStore()

const comments = ref<TeamBoardComment[]>([])
const loading = ref(true)
const loadFailed = ref(false)
const draft = ref('')
const posting = ref(false)

const authorName = (id: number) => teamMembersStore.nameOrBlank(id) || t('crm.teamBoard.comments.unknownAuthor')
const mentionable = () => teamMembersStore.items.filter(member => member.id !== userStore.id)

const load = async () => {
  loading.value = true
  loadFailed.value = false
  try {
    comments.value = await teamBoardStore.fetchComments(props.cardId)
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  if (!teamMembersStore.items.length) teamMembersStore.fetchAll().catch(() => {})
  load()
})
watch(() => props.cardId, load)

const post = async () => {
  const body = draft.value.trim()
  if (!body || posting.value) return
  posting.value = true
  try {
    const created = await teamBoardStore.addComment(props.cardId, body, mentionedIdsIn(body, mentionable()))
    comments.value = [...comments.value, created]
    draft.value = ''
    success(t('crm.teamBoard.comments.posted'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    posting.value = false
  }
}

const editingId = ref<number | null>(null)
const editDraft = ref('')
const savingEdit = ref(false)
const startEdit = (comment: TeamBoardComment) => {
  editingId.value = comment.id
  editDraft.value = comment.body
}
const saveEdit = async (comment: TeamBoardComment) => {
  const body = editDraft.value.trim()
  if (!body || savingEdit.value) return
  savingEdit.value = true
  try {
    const updated = await teamBoardStore.updateComment(comment.id, body, mentionedIdsIn(body, mentionable()))
    comments.value = comments.value.map(item => (item.id === updated.id ? updated : item))
    editingId.value = null
    success(t('crm.teamBoard.comments.edited'))
  } catch (err) {
    error(getApiErrorMessage(err, t('global.genericError')))
  } finally {
    savingEdit.value = false
  }
}

const { open: deleteOpen, target: deleteTarget, requestDelete, closeDelete } = useDeleteConfirm<TeamBoardComment>()
const confirmDelete = async () => {
  const comment = deleteTarget.value
  if (comment) {
    try {
      await teamBoardStore.removeComment(props.cardId, comment.id)
      comments.value = comments.value.filter(item => item.id !== comment.id)
      success(t('crm.teamBoard.comments.deleted'))
    } catch (err) {
      error(getApiErrorMessage(err, t('global.genericError')))
    }
  }
  closeDelete()
}
</script>
