import { beforeEach, describe, expect, it } from 'vitest'

const prospect = (id: number, status: string, position: number) => ({ id, status, position, name: `P${id}` }) as unknown as Prospect

describe('previewStatus (board moves shown before the API answers)', () => {
  const store = () => useProspectsStore()
  beforeEach(() => {
    store().$reset()
    store().items = [prospect(1, 'New', 1), prospect(2, 'Contacted', 7)]
  })

  it('moves the record at the drop position, and the undo puts it back', () => {
    const undo = store().previewStatus(1, 'Contacted', 3.5)
    expect(store().items[0]).toMatchObject({ status: 'Contacted', position: 3.5 })
    undo()
    expect(store().items[0]).toMatchObject({ status: 'New', position: 1 })
  })

  it('goes after every other card without a position', () => {
    store().previewStatus(1, 'Contacted')
    expect(store().items[0]!.position).toBe(8)
  })

  it('the undo leaves a newer copy alone', () => {
    const undo = store().previewStatus(1, 'Contacted')
    store().items[0] = prospect(1, 'Qualified', 2)
    undo()
    expect(store().items[0]!.status).toBe('Qualified')
  })

  it('ignores a record that is not loaded', () => {
    expect(() => store().previewStatus(99, 'Contacted')()).not.toThrow()
  })
})
