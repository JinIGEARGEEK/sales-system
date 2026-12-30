// Marketing mode (api-system-spec.md §7.10 in sales-system-api): the content
// board, its post schedule, social results and research. Dates are date-only
// 'YYYY-MM-DD' strings unless noted; numbers the team hasn't recorded are null.

type SocialChannel = 'instagram' | 'tiktok' | 'youtube' | 'facebook'
type ContentFormat = 'reel' | 'video' | 'carousel' | 'photo'
type ContentSource = 'manual' | 'own_results' | 'competitor' | 'trend' | 'market_gap' | 'customer_question' | 'hook'
type ContentStage = 'idea' | 'script' | 'production' | 'ready' | 'scheduled' | 'posted' | 'dropped'
type ContentIdeaStatus = 'new' | 'considering'
type ContentPostStatus = 'scheduled' | 'posted' | 'failed' | 'cancelled'
type ContentCaptions = Partial<Record<SocialChannel, string>>

interface ContentPost {
  id: number
  card_id: number
  channel: SocialChannel
  post_date: string
  // 'HH:MM'
  post_time: string
  status: ContentPostStatus
  failure_reason: string
  post_url: string
  posted_at: string | null
}

interface ContentCard {
  id: number
  title: string
  format: ContentFormat
  source: ContentSource
  stage: ContentStage
  // Only meaningful while the card is an idea.
  idea_status: ContentIdeaStatus
  // Why it is worth doing; fills the "Worth doing" chip.
  hot_reason: string
  note: string
  // Up to 3 opening lines; selected_hook is the index in use.
  hook_options: string[]
  selected_hook: number
  script: string
  file_url: string
  // Someone ticked "anyone with the link can open it".
  file_public: boolean
  length: string
  captions: ContentCaptions
  due_date: string | null
  stage_entered_at: string
  approved_at: string | null
  assignee_ids: number[]
  posts: ContentPost[]
  created_by: number | null
  created_at: string
  updated_at: string
}

type ContentCardPatch = Partial<Pick<ContentCard,
  'title' | 'format' | 'source' | 'stage' | 'idea_status' | 'hot_reason' | 'note' | 'hook_options' | 'selected_hook'
  | 'script' | 'file_url' | 'file_public' | 'length' | 'captions' | 'due_date' | 'assignee_ids'>>
// POST /marketing/contents. assignee_ids left out = the person adding it.
type ContentCardCreate = ContentCardPatch & { title: string, stage?: 'idea' | 'script', trend_id?: number }

interface ContentScheduleSlot {
  channel: SocialChannel
  post_date: string
  post_time: string
}
// PATCH /marketing/posts/:id
interface ContentPostPatch {
  status?: 'scheduled' | 'posted' | 'failed'
  post_url?: string
  failure_reason?: string
  post_date?: string
  post_time?: string
}

interface ContentHistoryEntry {
  id: number
  action: string
  user_id: number | null
  user_name: string
  details: {
    from?: ContentStage
    to?: ContentStage
    fields?: string[]
    added?: number[]
    removed?: number[]
    channel?: SocialChannel
    posts?: ContentScheduleSlot[]
    [key: string]: unknown
  } | null
  created_at: string
}

type ContentStageDaysKey = 'idea' | 'script' | ContentFormat | 'ready'
interface ContentChannelSetting {
  channel: SocialChannel
  // On by default in the scheduler.
  enabled: boolean
  // The suggested time: this many days from today, at `time` ('HH:MM').
  days_ahead: number
  time: string
}
interface MarketingSettings {
  // Who gets a card entering production; null = nobody.
  video_maker_id: number | null
  graphics_maker_id: number | null
  stage_days: Record<ContentStageDaysKey, number>
  channels: ContentChannelSetting[]
}

interface SocialPost {
  id: number
  channel: SocialChannel
  // The post's first line: what the hook library ranks.
  title: string
  format: ContentFormat | ''
  posted_on: string
  url: string
  views: number
  reach: number
  likes: number
  comments: number
  saves: number
  shares: number
}
type SocialPostPayload = Omit<SocialPost, 'id'>

interface SocialDailyStat {
  id: number
  channel: SocialChannel
  day: string
  views: number
  reach: number
  engagements: number
  shares: number
  new_followers: number
  followers: number | null
}
type SocialDailyStatPayload = Omit<SocialDailyStat, 'id'>

type SocialImportSkipReason = 'missing_title' | 'invalid_date' | 'invalid_number'
interface SocialImportResult {
  created: number
  updated: number
  // `row` is the 1-based index into the sent rows.
  skipped: { row: number, reason: SocialImportSkipReason }[]
}

interface MarketingTotals {
  views: number | null
  reach: number | null
  engagements: number | null
  shares: number | null
  new_followers: number | null
}
interface MarketingChannelInsight {
  channel: SocialChannel
  current: MarketingTotals
  previous: MarketingTotals
  followers: number | null
  posts_30d: number
  last_post_on: string | null
  // Median views of the channel's posts of the last 30 days; 0 without any.
  normal_views: number
}
interface MarketingPostInsight extends SocialPost {
  // Views against the channel's normal; null without a normal.
  times_normal: number | null
}
interface MarketingFormatInsight {
  format: ContentFormat
  posts: number
  median_views: number
  times_normal: number | null
}
type MarketingActionCode = 'add_numbers' | 'channel_silent' | 'repeat_winner' | 'post_regularly'
interface MarketingAction {
  code: MarketingActionCode
  channel: SocialChannel | ''
  days: number
  post: MarketingPostInsight | null
  posts_this_week: number
}
interface MarketingWork {
  new_ideas: number
  scripts_to_approve: number
  in_production: number
  ready_to_schedule: number
  scheduled: number
  overdue: number
  failed_posts: number
  approved_this_week: number
}
// GET /marketing/insights
interface MarketingInsights {
  period: { from: string, to: string, prev_from: string, prev_to: string }
  // The channel weekdays/posts/formats are about.
  channel: SocialChannel
  channels: MarketingChannelInsight[]
  // 14 days: the 7 before the period, then the period.
  daily: { day: string, views: Partial<Record<SocialChannel, number>> }[]
  // 0 = Sunday
  weekdays: { weekday: number, avg_reach: number | null }[]
  best_weekday: number | null
  posts: MarketingPostInsight[]
  formats: MarketingFormatInsight[]
  action: MarketingAction
  work: MarketingWork
}

interface MarketingCompetitor {
  id: number
  name: string
  channel: SocialChannel
  handle: string
  url: string
  followers: number
  checked_on: string | null
  note: string
  best_hook: string
  best_hook_views: number
  // Against the count at least 7 days older; null without one. Read-only.
  followers_change: number | null
  change_since: string | null
}
type MarketingCompetitorPayload = Omit<MarketingCompetitor, 'id' | 'followers_change' | 'change_since'>

type TrendDecision = 'undecided' | 'use' | 'skip'
interface MarketingTrend {
  id: number
  title: string
  category: string
  source_name: string
  source_url: string
  note: string
  decision: TrendDecision
  spotted_on: string
  // The idea made from it, if any. Read-only.
  content_card_id: number | null
}
type MarketingTrendPayload = Omit<MarketingTrend, 'id' | 'content_card_id'>

interface MarketingOwnHook {
  post_id: number
  text: string
  channel: SocialChannel
  views: number
  posted_on: string
  url: string
  times_normal: number | null
}
interface MarketingSavedHook {
  id: number
  text: string
  channel: SocialChannel | ''
  views: number
  competitor_id: number | null
  created_by: number | null
  created_at: string
}
// GET /marketing/hooks
interface MarketingHookLibrary {
  own: MarketingOwnHook[]
  own_total: number
  saved: MarketingSavedHook[]
  channels: { channel: SocialChannel, posts: number, median_views: number, winners: number }[]
  winners: number
}
type MarketingHookPayload = { text: string, channel?: SocialChannel | '', views?: number, competitor_id?: number | null }
