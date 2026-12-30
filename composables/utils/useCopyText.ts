import { useI18n } from 'vue-i18n'

// Copies text to the clipboard and says so. The browser refuses outside
// https or without a click; then the toast asks to copy it by hand.
export const useCopyText = () => {
  const { t } = useI18n()
  const { success, error } = useNotify()

  const copyText = async (text: string, copied = t('global.copied'), failed = t('global.copyFailed')): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      success(copied)
      return true
    } catch {
      error(failed)
      return false
    }
  }

  // The same copy without a toast, for a step that shows the result itself
  // (CrmSendQuoteModal). Call it straight from the click: Safari refuses a
  // copy that waited for a request first.
  const copyQuietly = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  }

  return { copyText, copyQuietly }
}
