// Tracked links (Marketing mode): a page's address with utm tags on it. A
// website form that passes the tags on creates a record the API links to the
// post or ad campaign by itself (utm_campaign). Mirrors the API's
// marketing.links, checked by tests/contracts/apiRules.nuxt.spec.ts.
export const CONTENT_LINK = {
  // utm_campaign of a post's links: 'post-<content card id>'.
  campaign_prefix: 'post-',
  medium: 'social',
} as const

export interface LinkTags {
  source: string
  medium: string
  campaign: string
}

export const contentLinkTags = (cardId: number, channel: SocialChannel): LinkTags => ({
  source: channel,
  medium: CONTENT_LINK.medium,
  campaign: `${CONTENT_LINK.campaign_prefix}${cardId}`,
})

// Search ads are cost per click, the rest paid social: the names Google
// Analytics groups them by.
export const adLinkTags = (campaign: Pick<AdCampaign, 'platform' | 'utm_campaign'>): LinkTags => ({
  source: campaign.platform,
  medium: campaign.platform === 'google' ? 'cpc' : 'paid_social',
  campaign: campaign.utm_campaign,
})

// Whether a record's utm_campaign is some post's tracked link.
export const isContentLinkTag = (utmCampaign: string) =>
  new RegExp(`^${CONTENT_LINK.campaign_prefix}\\d+$`, 'i').test(utmCampaign.trim())

// The page's address with the tags, its own query and #part kept; null while
// it isn't a web address ("example.com/page" is taken as https).
export const trackedLink = (page: string, tags: LinkTags): string | null => {
  const typed = page.trim()
  if (!typed || /\s/.test(typed)) return null
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(typed) ? typed : `https://${typed}`)
    if (!/^https?:$/.test(url.protocol) || !url.hostname.includes('.')) return null
    url.searchParams.set('utm_source', tags.source)
    url.searchParams.set('utm_medium', tags.medium)
    url.searchParams.set('utm_campaign', tags.campaign)
    return url.toString()
  } catch {
    return null
  }
}
