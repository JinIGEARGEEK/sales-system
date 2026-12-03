import { useI18n } from 'vue-i18n'

// Opens an uploaded file (an Attachment, a Quote PDF, a signed Contract).
// The API serves them at a root-level "/uploads/<key>" behind the same
// Bearer auth as /api/v1, so a plain link opened in a new tab has no token
// and gets a 401. Instead the file is fetched through $api (which adds the
// token) as a blob and shown in a new tab — PDFs and images open in the
// browser's viewer, anything else downloads under its own name.
const VIEWABLE = /^(application\/pdf|image\/)/
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', heic: 'image/heic',
}

export const useOpenUpload = () => {
  const { t } = useI18n()
  const { error } = useNotify()
  const { public: { API_URL } } = useRuntimeConfig()

  return async (path: string, fileName: string, mimeType?: string | null) => {
    const type = mimeType || MIME_BY_EXTENSION[fileName.split('.').pop()?.toLowerCase() ?? ''] || ''
    const viewable = VIEWABLE.test(type)
    // Opened before the fetch, while the click still counts as a user
    // gesture — a window.open after an await is blocked as a pop-up.
    const tab = viewable ? window.open('', '_blank') : null
    try {
      const { $api } = useNuxtApp()
      const response = await $api.get(path, {
        baseURL: (API_URL || '').replace(/\/$/, ''),
        responseType: 'blob',
        skipErrorRedirect: true,
      })
      const url = URL.createObjectURL(new Blob([response.data], { type: type || 'application/octet-stream' }))
      if (tab) {
        tab.location.href = url
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = fileName
        link.click()
      }
      // The new tab has loaded it by then; the object URL is no longer needed.
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch {
      tab?.close()
      error(t('global.fileOpenFailed'))
    }
  }
}
