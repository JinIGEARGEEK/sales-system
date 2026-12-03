import { describe, it, expect, vi, afterEach } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

// The API serves uploads behind Bearer auth, so they're fetched through
// $api (which adds the token) and shown from a blob, never linked directly.
describe('useOpenUpload', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('fetches a PDF/image with the token and shows it in a tab opened up front', async () => {
    const tab = { location: { href: '' }, close: vi.fn() }
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: new Blob(['x']) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file')

    await useOpenUpload()('/uploads/abc.png', 'photo.png', 'image/png')

    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(get).toHaveBeenCalledWith('/uploads/abc.png', expect.objectContaining({ responseType: 'blob', skipErrorRedirect: true }))
    // Root-level /uploads, not under /api/v1.
    expect(get.mock.calls[0]![1]!.baseURL).not.toMatch(/\/api\/v1$/)
    expect(tab.location.href).toBe('blob:file')
  })

  it('guesses the type from the name, and downloads what a browser can\'t show', async () => {
    const open = vi.spyOn(window, 'open')
    vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: new Blob(['x']) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:sheet')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    await useOpenUpload()('/uploads/abc.xlsx', 'report.xlsx')

    expect(open).not.toHaveBeenCalled()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('closes the blank tab when the fetch fails', async () => {
    const tab = { location: { href: '' }, close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
    vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValue(new Error('401'))

    await useOpenUpload()('/uploads/abc.pdf', 'scan.PDF')

    expect(tab.close).toHaveBeenCalled()
  })
})
