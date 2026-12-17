import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const MESSAGES = { addSuccess: 'add.ok', removeSuccess: 'remove.ok' }
const payload = { files: [], category: 'other', caption: '' } as unknown as AttachmentFormSubmit

describe('useRecordAttachments', () => {
  beforeEach(() => {
    useAttachmentsStore().$reset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('load() fetches this record\'s files and ends the loading state, also when the fetch fails', async () => {
    const store = useAttachmentsStore()
    const fetch = vi.spyOn(store, 'fetchForRelated').mockResolvedValueOnce([])
    const { loading, load } = useRecordAttachments('lead', 4, MESSAGES)
    expect(loading.value).toBe(true)
    await load()
    expect(fetch).toHaveBeenCalledWith('lead', 4)
    expect(loading.value).toBe(false)

    fetch.mockRejectedValueOnce(new Error('boom'))
    const failing = useRecordAttachments('lead', 4, MESSAGES)
    await failing.load()
    expect(failing.loading.value).toBe(false)
  })

  it('onAdd uploads through the store; a failure resolves false so the dialog stays open', async () => {
    const store = useAttachmentsStore()
    const add = vi.spyOn(store, 'addFromForm').mockResolvedValueOnce([])
    const { onAdd } = useRecordAttachments('company', 9, MESSAGES)

    expect(await onAdd(payload)).toBeUndefined()
    expect(add).toHaveBeenCalledWith('company', 9, payload)

    add.mockRejectedValueOnce(new Error('too big'))
    expect(await onAdd(payload)).toBe(false)
  })

  it('onRemove deletes by id and swallows a failure after toasting it', async () => {
    const store = useAttachmentsStore()
    const remove = vi.spyOn(store, 'remove').mockResolvedValue(undefined as never)
    const { onRemove } = useRecordAttachments('deal', 2, MESSAGES)

    await onRemove(31)
    expect(remove).toHaveBeenCalledWith(31)

    remove.mockRejectedValueOnce(new Error('nope'))
    await expect(onRemove(32)).resolves.toBeUndefined()
  })

  it('lists only this record\'s attachments', () => {
    const store = useAttachmentsStore()
    store.items = [
      { id: 1, related_type: 'lead', related_id: 4, file_name: 'a.pdf' },
      { id: 2, related_type: 'lead', related_id: 5, file_name: 'b.pdf' },
      { id: 3, related_type: 'deal', related_id: 4, file_name: 'c.pdf' },
    ] as unknown as Attachment[]
    const { attachments } = useRecordAttachments('lead', 4, MESSAGES)
    expect(attachments.value.map(a => a.id)).toEqual([1])
  })
})
