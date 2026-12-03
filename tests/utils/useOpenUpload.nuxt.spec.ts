import { describe, it, expect, vi, afterEach } from 'vitest'
import { AxiosError, type AxiosResponse } from 'axios'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const toastAdd = vi.fn()
const overlayOpen = vi.fn(() => ({ result: Promise.resolve() }))
const overlayCreate = vi.fn((..._args: unknown[]) => ({ open: overlayOpen }))
mockNuxtImport('useToast', () => () => ({ add: toastAdd }))
mockNuxtImport('useOverlay', () => () => ({ create: overlayCreate }))

const notFound = () => new AxiosError('404', 'ERR_BAD_REQUEST', undefined, undefined, { status: 404, data: {} } as AxiosResponse)

// The API serves uploads behind Bearer auth, so they're fetched through
// $api (which adds the token) and shown from a blob, never linked directly.
describe('useOpenUpload', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    toastAdd.mockClear()
    overlayCreate.mockClear()
  })

  it('fetches a PDF/image with the token and previews it in the app', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: new Blob(['x']) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file')

    const result = await useOpenUpload().openUpload('/uploads/abc.png', 'photo.png', 'image/png')

    expect(result).toBe('shown')
    expect(get).toHaveBeenCalledWith('/uploads/abc.png', expect.objectContaining({ responseType: 'blob', skipErrorRedirect: true }))
    // Root-level /uploads, not under /api/v1.
    expect(get.mock.calls[0]![1]!.baseURL).not.toMatch(/\/api\/v1$/)
    expect(overlayCreate).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ props: { url: 'blob:file', fileName: 'photo.png', type: 'image/png' } }))
  })

  it('guesses the type from the name, and downloads what a browser can\'t show', async () => {
    vi.spyOn(useNuxtApp().$api, 'get').mockResolvedValue({ data: new Blob(['x']) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:sheet')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})

    expect(await useOpenUpload().openUpload('/uploads/abc.xlsx', 'report.xlsx')).toBe('downloaded')
    expect(overlayCreate).not.toHaveBeenCalled()
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('ignores a second click while the first is still loading', async () => {
    let resolve!: (value: { data: Blob }) => void
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockReturnValue(new Promise((r) => { resolve = r }))
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:file')
    const { openUpload, opening } = useOpenUpload()

    const first = openUpload('/uploads/a.pdf', 'a.pdf')
    expect(opening.value).toBe('/uploads/a.pdf')
    expect(await openUpload('/uploads/a.pdf', 'a.pdf')).toBe('busy')
    resolve({ data: new Blob(['x']) })
    expect(await first).toBe('shown')
    expect(get).toHaveBeenCalledTimes(1)
    expect(opening.value).toBeNull()
  })

  it('says the file is gone on a 404, and "try again" on anything else', async () => {
    const get = vi.spyOn(useNuxtApp().$api, 'get').mockRejectedValueOnce(notFound())
    expect(await useOpenUpload().openUpload('/uploads/gone.pdf', 'gone.pdf')).toBe('missing')
    expect(toastAdd).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'global.fileMissing' }))

    get.mockRejectedValueOnce(new Error('network'))
    expect(await useOpenUpload().openUpload('/uploads/x.pdf', 'x.pdf')).toBe('failed')
    expect(toastAdd).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'global.fileOpenFailed' }))
  })
})
