import { describe, expect, it } from 'vitest'

describe('trackedLink', () => {
  const tags = contentLinkTags(12, 'instagram')

  it('adds a post\'s tags and keeps the page\'s own query and part', () => {
    expect(trackedLink('https://example.com/contact?lang=th#form', tags))
      .toBe('https://example.com/contact?lang=th&utm_source=instagram&utm_medium=social&utm_campaign=post-12#form')
  })

  it('takes an address typed without https, and replaces old tags', () => {
    expect(trackedLink(' example.com ', tags)).toBe('https://example.com/?utm_source=instagram&utm_medium=social&utm_campaign=post-12')
    expect(trackedLink('https://example.com/?utm_campaign=old', tags)).toContain('utm_campaign=post-12')
  })

  it.each(['', 'example', 'not a page', 'ftp://example.com', 'javascript:alert(1)'])('refuses %j', (page) => {
    expect(trackedLink(page, tags)).toBeNull()
  })

  it('tags an ad with its platform and its own utm_campaign', () => {
    expect(adLinkTags({ platform: 'google', utm_campaign: 'dec' })).toEqual({ source: 'google', medium: 'cpc', campaign: 'dec' })
    expect(adLinkTags({ platform: 'facebook', utm_campaign: 'dec' }).medium).toBe('paid_social')
  })

  it('knows a post\'s tag from an ad\'s', () => {
    expect([isContentLinkTag('post-12'), isContentLinkTag(' POST-3 '), isContentLinkTag('post-x'), isContentLinkTag('dec_post-1')]).toEqual([true, true, false, false])
  })
})
