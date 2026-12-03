import { useI18n } from 'vue-i18n'
import FilePreviewModal from '~/components/Crm/FilePreviewModal.vue'

// Uploaded files (an Attachment, a Quote PDF, a signed Contract) live at a
// root-level "/uploads/<key>" behind the same Bearer auth as /api/v1, so a
// plain link has no token and gets a 401. They're fetched through $api
// (which adds the token) as a blob instead.
const VIEWABLE = /^(application\/pdf|image\/)/
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
}

// The stored MIME type, else a guess from the file name ('' when unknown).
export const uploadMimeType = (fileName: string, mimeType?: string | null) =>
  mimeType || MIME_BY_EXTENSION[fileName.split('.').pop()?.toLowerCase() ?? ''] || ''

export const isImageUpload = (fileName: string, mimeType?: string | null) =>
  uploadMimeType(fileName, mimeType).startsWith('image/')

// Fetches an upload with the login token, typed so a browser can show it.
// Throws the $api error as is (a 404 means the file is gone from storage).
export const useUploadBlob = () => {
  const { $api } = useNuxtApp()
  const { public: { API_URL } } = useRuntimeConfig()
  return async (path: string, type: string) => {
    const response = await $api.get(path, {
      // Root-level /uploads, not under /api/v1.
      baseURL: (API_URL || '').replace(/\/$/, ''),
      responseType: 'blob',
      skipErrorRedirect: true,
    })
    return new Blob([response.data], { type: type || 'application/octet-stream' })
  }
}

export type OpenUploadResult = 'shown' | 'downloaded' | 'missing' | 'failed' | 'busy'

// Opens an upload: PDFs and images in an in-app preview (CrmFilePreviewModal,
// with Download / Open in new tab), anything else downloads under its own
// name. `opening` is the path being fetched — a list shows a spinner on it,
// and a second click meanwhile is ignored ('busy') rather than fetching (and
// failing) twice. A 404 says the file is no longer on the server ('missing',
// so a list can offer to upload it again) instead of a generic retry.
export const useOpenUpload = () => {
  const { t } = useI18n()
  const { error } = useNotify()
  const overlay = useOverlay()
  const fetchBlob = useUploadBlob()
  const opening = ref<string | null>(null)

  const openUpload = async (path: string, fileName: string, mimeType?: string | null): Promise<OpenUploadResult> => {
    if (opening.value) return 'busy'
    opening.value = path
    try {
      const type = uploadMimeType(fileName, mimeType)
      const url = URL.createObjectURL(await fetchBlob(path, type))
      if (VIEWABLE.test(type)) {
        const modal = overlay.create(FilePreviewModal, { destroyOnClose: true, props: { url, fileName, type } })
        Promise.resolve(modal.open().result).finally(() => URL.revokeObjectURL(url))
        return 'shown'
      }
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
      return 'downloaded'
    } catch (err) {
      if (getApiErrorStatus(err) === 404) {
        error(t('global.fileMissing'))
        return 'missing'
      }
      error(t('global.fileOpenFailed'))
      return 'failed'
    } finally {
      opening.value = null
    }
  }

  return { openUpload, opening }
}
