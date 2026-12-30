// How a scheduled post's state looks everywhere it shows (board, calendar,
// card dialog): an icon and a text colour, never colour alone.
export const POST_STATUS_ICONS: Record<ContentPostStatus, string> = {
  scheduled: 'material-symbols:schedule-outline',
  posted: 'material-symbols:check-circle-outline',
  failed: 'material-symbols:error-outline',
  cancelled: 'material-symbols:cancel-outline',
}
export const POST_STATUS_CLASSES: Record<ContentPostStatus, string> = {
  scheduled: 'text-(--color-info-toast)',
  posted: 'text-(--color-success-text)',
  failed: 'text-(--color-danger-text)',
  cancelled: 'text-(--color-gray)',
}
export const POST_STATUS_COLORS: Record<ContentPostStatus, 'info' | 'success' | 'error' | 'neutral'> = {
  scheduled: 'info',
  posted: 'success',
  failed: 'error',
  cancelled: 'neutral',
}
// Where a post is made by hand on each platform.
export const POSTING_URLS: Record<SocialChannel, string> = {
  instagram: 'https://www.instagram.com/',
  tiktok: 'https://www.tiktok.com/upload',
  youtube: 'https://www.youtube.com/upload',
  facebook: 'https://www.facebook.com/',
}
