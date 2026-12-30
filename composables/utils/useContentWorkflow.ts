import { MARKETING_ROLES } from '~/constants/roles'

// The content board's rules (Marketing mode, /marketing/content). The lists,
// moves and limits mirror the API's internal/models/content.go and are checked
// against contracts/api-rules.json (tests/contracts/apiRules.nuxt.spec.ts).

export const SOCIAL_CHANNELS: SocialChannel[] = ['instagram', 'tiktok', 'youtube', 'facebook']
export const CONTENT_FORMATS: ContentFormat[] = ['reel', 'video', 'carousel', 'photo']
export const CONTENT_SOURCES: ContentSource[] = ['manual', 'own_results', 'competitor', 'trend', 'market_gap', 'customer_question', 'hook']
export const CONTENT_STAGES: ContentStage[] = ['idea', 'script', 'production', 'ready', 'scheduled', 'posted', 'dropped']
export const CONTENT_REPEATS: ContentRepeat[] = ['none', 'weekly', 'biweekly', 'monthly']
// The board's columns: everything but dropped (the Ideas page lists those).
export const CONTENT_BOARD_STAGES: ContentStage[] = CONTENT_STAGES.filter(stage => stage !== 'dropped')

// PATCH stage. Scheduled and posted are never set by hand: they follow the
// posts (PUT .../schedule, PATCH /marketing/posts/:id).
export const CONTENT_STAGE_MOVES: Record<ContentStage, ContentStage[]> = {
  idea: ['script', 'dropped'],
  script: ['production', 'idea', 'dropped'],
  production: ['ready', 'script', 'dropped'],
  ready: ['production', 'dropped'],
  scheduled: [],
  posted: [],
  dropped: ['idea'],
}

export const CONTENT_LIMITS = {
  max_title_length: 200,
  max_hot_reason_length: 300,
  max_note_length: 4000,
  max_script_length: 10000,
  max_hooks: 3,
  max_hook_length: 300,
  max_caption_length: 5000,
  max_assignees: 10,
  min_stage_days: 1,
  max_stage_days: 60,
  max_days_ahead: 60,
  max_reason_length: 300,
  max_caption_ending_length: 1000,
} as const

// Several lines on purpose, like every object constant followed by another
// export: the auto-import scan reads a one-line `{ a: 1, b: 2 }` on into the
// next line and misses the export there.
export const DEFAULT_CONTENT_STAGE_DAYS: Record<ContentStageDaysKey, number> = {
  idea: 2,
  script: 2,
  reel: 3,
  video: 5,
  carousel: 2,
  photo: 1,
  ready: 1,
}
export const DEFAULT_CONTENT_CHANNELS: ContentChannelSetting[] = [
  { channel: 'instagram', enabled: true, days_ahead: 1, time: '07:30', caption_ending: '' },
  { channel: 'tiktok', enabled: true, days_ahead: 1, time: '19:00', caption_ending: '' },
  { channel: 'youtube', enabled: true, days_ahead: 2, time: '12:00', caption_ending: '' },
  { channel: 'facebook', enabled: false, days_ahead: 2, time: '20:00', caption_ending: '' },
]

// Posted cards older than this leave the board (GET posted_within_days).
export const CONTENT_POSTED_WITHIN_DAYS = 30

export const CONTENT_STAGE_COLORS: Record<ContentStage, string> = {
  idea: '#9B51E0',
  script: '#5B5FE9',
  production: '#F5A623',
  ready: '#4A9FE8',
  scheduled: '#00A9A5',
  posted: '#00C875',
  dropped: '#808080',
}

export const SOCIAL_CHANNEL_ICONS: Record<SocialChannel, string> = {
  instagram: 'material-symbols:photo-camera-outline',
  tiktok: 'material-symbols:music-note',
  youtube: 'material-symbols:smart-display-outline',
  facebook: 'material-symbols:thumb-up-outline',
}
export const CONTENT_FORMAT_ICONS: Record<ContentFormat, string> = {
  reel: 'material-symbols:movie-outline',
  video: 'material-symbols:videocam-outline',
  carousel: 'material-symbols:view-carousel-outline',
  photo: 'material-symbols:image-outline',
}

// Posts that still count: a cancelled one is history.
export const livePosts = (card: Pick<ContentCard, 'posts'>) => card.posts.filter(post => post.status !== 'cancelled')
export const hasFailedPost = (card: Pick<ContentCard, 'posts'>) => card.posts.some(post => post.status === 'failed')

// ── The one next step on each card ─────────────────────────────────────

export type ContentNextStepKey = 'approve' | 'approve_script' | 'add_file' | 'schedule' | 'mark_posted' | 'retry' | 'add_results' | 'restore'

// The time a post is due to go out, as this browser's local time.
export const postMoment = (post: Pick<ContentPost, 'post_date' | 'post_time'>): Date => {
  const [year, month, day] = post.post_date.split('-').map(Number)
  const [hour, minute] = post.post_time.split(':').map(Number)
  return new Date(year!, month! - 1, day!, hour, minute)
}
// Scheduled posts whose time has come: someone should post them and say so.
export const duePosts = (card: Pick<ContentCard, 'posts'>, now: Date = new Date()) =>
  card.posts.filter(post => post.status === 'scheduled' && postMoment(post) <= now)

export const contentNextStep = (card: Pick<ContentCard, 'stage' | 'posts'>, now: Date = new Date()): ContentNextStepKey | null => {
  switch (card.stage) {
    case 'idea': return 'approve'
    case 'script': return 'approve_script'
    case 'production': return 'add_file'
    case 'ready': return 'schedule'
    case 'dropped': return 'restore'
    default:
      if (hasFailedPost(card)) return 'retry'
      if (duePosts(card, now).length) return 'mark_posted'
      return card.posts.some(post => post.results_due) ? 'add_results' : null
  }
}

// What a stage needs before the card may enter it (the API 422s on the same
// field), so the dialog can open on the missing input instead.
export const contentMoveNeeds = (
  card: Pick<ContentCard, 'script' | 'file_url' | 'file_public'>,
  to: ContentStage,
): 'script' | 'file_url' | 'file_public' | null => {
  if (to === 'production' && !card.script.trim()) return 'script'
  if (to === 'ready' && !card.file_url.trim()) return 'file_url'
  if (to === 'ready' && !card.file_public) return 'file_public'
  return null
}

// ── Who may do what ────────────────────────────────────────────────────

export type ContentAccess = 'full' | 'limited' | 'read'
// Fields Operation may change on a card assigned to it.
export const CONTENT_LIMITED_FIELDS = ['note', 'file_url', 'file_public', 'length'] as const
export const contentCardAccess = (card: Pick<ContentCard, 'assignee_ids'> | null, userId: number, role: Role): ContentAccess => {
  if (MARKETING_ROLES.includes(role)) return 'full'
  return role === 'Operation' && !!card?.assignee_ids.includes(userId) ? 'limited' : 'read'
}
// Whether that access covers the card's next step (Operation: only handing in
// the finished file).
export const canTakeNextStep = (access: ContentAccess, step: ContentNextStepKey | null) =>
  !!step && (access === 'full' || (access === 'limited' && step === 'add_file'))

// ── Due dates ──────────────────────────────────────────────────────────

export type ContentDueTone = 'overdue' | 'soon' | 'normal'
export const contentDueTone = (card: Pick<ContentCard, 'stage' | 'due_date'>, now: Date = new Date()): ContentDueTone | null => {
  if (!card.due_date || card.stage === 'posted' || card.stage === 'dropped') return null
  const days = daysUntilDateOnly(card.due_date, now)
  if (days < 0) return 'overdue'
  return days <= 1 ? 'soon' : 'normal'
}
export const isContentOverdue = (card: Pick<ContentCard, 'stage' | 'due_date'>, now: Date = new Date()) => contentDueTone(card, now) === 'overdue'

// Earliest due first, no due date last; posted cards newest first.
export const sortContentCards = (cards: readonly ContentCard[], stage: ContentStage): ContentCard[] => {
  const byId = (a: ContentCard, b: ContentCard) => a.id - b.id
  if (stage === 'posted') return [...cards].sort((a, b) => b.stage_entered_at.localeCompare(a.stage_entered_at) || byId(b, a))
  return [...cards].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || byId(a, b))
}

// ── The team strip ─────────────────────────────────────────────────────

export interface ContentWorkload {
  userId: number
  open: number
  byStage: Partial<Record<ContentStage, number>>
  overdue: ContentCard[]
}
// Open work per person (a card with two people counts for both), busiest first.
export const contentWorkloads = (cards: readonly ContentCard[], now: Date = new Date()): ContentWorkload[] => {
  const byUser = new Map<number, ContentWorkload>()
  for (const card of cards) {
    if (card.stage === 'posted' || card.stage === 'dropped') continue
    for (const userId of card.assignee_ids) {
      const row = byUser.get(userId) ?? { userId, open: 0, byStage: {}, overdue: [] }
      row.open++
      row.byStage[card.stage] = (row.byStage[card.stage] ?? 0) + 1
      if (isContentOverdue(card, now)) row.overdue.push(card)
      byUser.set(userId, row)
    }
  }
  return [...byUser.values()].sort((a, b) => b.open - a.open || a.userId - b.userId)
}

// ── Scripts (a template, no AI) ────────────────────────────────────────

type Translate = (key: string, params?: Record<string, unknown>) => string

// A script to fill in, opening with the chosen hook.
export const scriptFromHook = (hook: string, t: Translate): string => [
  t('marketing.script.hook', { hook: hook.trim() }),
  t('marketing.script.opening'),
  t('marketing.script.problem'),
  t('marketing.script.steps'),
  t('marketing.script.close'),
].join('\n')

// What approving an idea adds, so it reaches Script with something to edit:
// the title as the first hook when there is none, and the template when there
// is no script. Never replaces what someone wrote.
export const scriptStart = (card: Pick<ContentCard, 'title' | 'hook_options' | 'selected_hook' | 'script'>, t: Translate): ContentCardPatch => {
  const hooks = card.hook_options.length ? card.hook_options : [card.title.slice(0, CONTENT_LIMITS.max_hook_length)]
  return {
    ...(card.hook_options.length ? {} : { hook_options: hooks, selected_hook: 0 }),
    ...(card.script.trim() ? {} : { script: scriptFromHook(hooks[card.selected_hook] ?? hooks[0]!, t) }),
  }
}

// ── Saving ─────────────────────────────────────────────────────────────

// The hook inputs as the API takes them: blank lines dropped, the choice
// still pointing at the same line.
export const hooksPayload = (options: readonly string[], selected: number): Required<Pick<ContentCardPatch, 'hook_options' | 'selected_hook'>> => {
  const kept = options.map((text, index) => ({ text: text.trim(), index })).filter(option => option.text)
  return { hook_options: kept.map(option => option.text), selected_hook: Math.max(0, kept.findIndex(option => option.index === selected)) }
}

// PATCH sends only what differs from the saved card.
export const contentChanges = (payload: ContentCardPatch, card: ContentCard): ContentCardPatch =>
  Object.fromEntries(Object.entries(payload).filter(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(card[key as keyof ContentCard]))) as ContentCardPatch

// ── Scheduling ─────────────────────────────────────────────────────────

const pad = (value: number) => String(value).padStart(2, '0')
const toDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

export const isSlotInPast = (slot: Pick<ContentScheduleSlot, 'post_date' | 'post_time'>, now: Date = new Date()) => postMoment(slot) <= now
const dayAfter = (day: string, by = 1) => toDay(addDays(dateOnlyToLocalNoon(day), by))

// The days each channel already has something planned or posted, so a
// suggestion never puts two pieces on one day.
export type TakenDays = Record<SocialChannel, Set<string>>
export const takenDays = (cards: readonly ContentCard[], exceptCardId?: number): TakenDays => {
  const days = Object.fromEntries(SOCIAL_CHANNELS.map(channel => [channel, new Set<string>()])) as TakenDays
  for (const card of cards) {
    if (card.id === exceptCardId) continue
    for (const post of livePosts(card)) days[post.channel].add(post.post_date)
  }
  return days
}
// The channel's first free day from `day` on, at its usual time.
const freeSlot = (setting: ContentChannelSetting, day: string, now: Date, taken?: TakenDays): ContentScheduleSlot => {
  const slot = { channel: setting.channel, post_date: day, post_time: setting.time }
  while (isSlotInPast(slot, now) || taken?.[setting.channel].has(slot.post_date)) slot.post_date = dayAfter(slot.post_date)
  return slot
}
// The settings' suggested time for a channel: later when that moment has
// passed (days_ahead 0) or the day already has a post.
export const suggestedSlot = (setting: ContentChannelSetting, now: Date = new Date(), taken?: TakenDays): ContentScheduleSlot =>
  freeSlot(setting, toDay(addDays(now, setting.days_ahead)), now, taken)

// Slots for several pieces at once: one every `every` days from `start`, on
// each channel at its usual time, past the days already taken.
export const bulkSlots = (
  count: number,
  settings: readonly ContentChannelSetting[],
  { start, every, taken, now = new Date() }: { start: string, every: number, taken?: TakenDays, now?: Date },
): ContentScheduleSlot[][] => {
  const from = new Map<SocialChannel, string>()
  return Array.from({ length: count }, () => settings.map((setting) => {
    const slot = freeSlot(setting, from.get(setting.channel) ?? start, now, taken)
    from.set(setting.channel, dayAfter(slot.post_date, every))
    return slot
  }))
}

// What a caption starts from: the chosen hook, then the channel's usual
// ending with this post's tracked link in it. A line asking for the link is
// left out while no website is set.
export const CAPTION_LINK = '{link}'
export const captionStart = (
  card: Pick<ContentCard, 'id' | 'hook_options' | 'selected_hook'>,
  setting: Pick<ContentChannelSetting, 'channel' | 'caption_ending'>,
  website = '',
): string => {
  const link = trackedLink(website, contentLinkTags(card.id, setting.channel))
  const ending = (setting.caption_ending ?? '').split('\n')
    .filter(line => link || !line.includes(CAPTION_LINK))
    .map(line => line.replaceAll(CAPTION_LINK, link ?? ''))
    .join('\n')
  return [card.hook_options[card.selected_hook] ?? '', ending].map(part => part.trim()).filter(Boolean).join('\n\n').slice(0, CONTENT_LIMITS.max_caption_length)
}

// ── Making it again ────────────────────────────────────────────────────

// A new card that starts from one already made: same text, straight at
// Script, since nobody has to decide on the idea again.
export const anotherLike = (card: Pick<ContentCard, 'title' | 'format' | 'source' | 'stage' | 'hook_options' | 'selected_hook' | 'script'>): Partial<ContentCardCreate> => ({
  title: card.title,
  format: card.format,
  source: card.stage === 'posted' ? 'own_results' : card.source,
  stage: 'script',
  hook_options: [...card.hook_options],
  selected_hook: card.selected_hook,
  script: card.script,
})

// ── Calendar ───────────────────────────────────────────────────────────

// One calendar line: a card's posts at the same date and time, together.
export interface ContentCalendarEntry {
  key: string
  card: ContentCard
  date: string
  time: string
  posts: ContentPost[]
  // failed wins, then scheduled while any is still to go out.
  status: 'scheduled' | 'posted' | 'failed'
}
export const contentCalendarEntries = (cards: readonly ContentCard[]): ContentCalendarEntry[] => {
  const entries = new Map<string, ContentCalendarEntry>()
  for (const card of cards) {
    for (const post of livePosts(card)) {
      const key = `${card.id}|${post.post_date}|${post.post_time}`
      const entry = entries.get(key) ?? { key, card, date: post.post_date, time: post.post_time, posts: [], status: 'posted' as const }
      entry.posts.push(post)
      entries.set(key, entry)
    }
  }
  for (const entry of entries.values()) {
    if (entry.posts.some(post => post.status === 'failed')) entry.status = 'failed'
    else if (entry.posts.some(post => post.status === 'scheduled')) entry.status = 'scheduled'
  }
  return [...entries.values()].sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.card.id - b.card.id)
}

// The month's grid as whole weeks from Sunday: 'YYYY-MM' → its days, with the
// neighbouring months' days that complete the first and last week.
export const monthGrid = (month: string): { day: string, inMonth: boolean }[] => {
  const [year, monthNumber] = month.split('-').map(Number)
  const first = new Date(year!, monthNumber! - 1, 1, 12)
  const start = addDays(first, -first.getDay())
  const daysInMonth = new Date(year!, monthNumber!, 0).getDate()
  const cells = Math.ceil((first.getDay() + daysInMonth) / 7) * 7
  return Array.from({ length: cells }, (_, index) => {
    const date = addDays(start, index)
    return { day: toDay(date), inMonth: date.getMonth() === monthNumber! - 1 }
  })
}
export const shiftMonth = (month: string, by: number): string => {
  const [year, monthNumber] = month.split('-').map(Number)
  return toDay(new Date(year!, monthNumber! - 1 + by, 1, 12)).slice(0, 7)
}
