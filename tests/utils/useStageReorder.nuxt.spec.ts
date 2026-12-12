import { describe, it, expect, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { sortStageRows, stageReorderChanges, useStageReorder } from '~/composables/utils/useStageReorder'

vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))
const { successMock, errorMock } = vi.hoisted(() => ({ successMock: vi.fn(), errorMock: vi.fn() }))
mockNuxtImport('useNotify', () => () => ({ success: successMock, error: errorMock, info: vi.fn(), warning: vi.fn(), notify: vi.fn() }))

const row = (id: number, sort_order: number) => ({ id, sort_order, name: `S${id}` })

describe('stageReorderChanges', () => {
  it('keeps the existing slots and changes only the rows that move', () => {
    const rows = [row(1, 10), row(2, 20), row(3, 30), row(4, 40)]
    expect(stageReorderChanges(rows, 3, 1)).toEqual({
      order: [1, 4, 2, 3],
      changes: [{ id: 4, sort_order: 20 }, { id: 2, sort_order: 30 }, { id: 3, sort_order: 40 }],
    })
    expect(stageReorderChanges(rows, 0, 1).changes).toEqual([{ id: 2, sort_order: 10 }, { id: 1, sort_order: 20 }])
  })

  it('renumbers 1..n when sort_orders repeat', () => {
    const rows = sortStageRows([row(2, 0), row(1, 0), row(3, 1)])
    expect(rows.map(r => r.id)).toEqual([1, 2, 3])
    expect(stageReorderChanges(rows, 2, 0)).toEqual({
      order: [3, 1, 2],
      // id 3 already sits at 1.
      changes: [{ id: 1, sort_order: 2 }, { id: 2, sort_order: 3 }],
    })
  })

  it('does nothing for a no-op or out-of-range move', () => {
    const rows = [row(1, 1), row(2, 2)]
    expect(stageReorderChanges(rows, 1, 1).changes).toEqual([])
    expect(stageReorderChanges(rows, 0, 5).changes).toEqual([])
  })
})

describe('useStageReorder', () => {
  it('saves one row at a time and shows the new order at once', async () => {
    const items = ref([row(1, 1), row(2, 2), row(3, 3)])
    const saved: Array<[number, number]> = []
    const { rows, move } = useStageReorder({
      items: () => items.value,
      save: async (r, sortOrder) => {
        saved.push([r.id, sortOrder])
        items.value = items.value.map(i => (i.id === r.id ? { ...i, sort_order: sortOrder } : i))
      },
      refresh: async () => {},
      successMessage: () => 'Order saved',
    })
    const done = move(3, 0)
    expect(rows.value.map(r => r.id)).toEqual([3, 1, 2])
    await done
    expect(saved).toEqual([[3, 1], [1, 2], [2, 3]])
    expect(rows.value.map(r => r.id)).toEqual([3, 1, 2])
    expect(successMock).toHaveBeenCalledWith('Order saved')
  })

  it('puts saved rows back and re-reads the list when a save fails', async () => {
    const items = ref([row(1, 1), row(2, 2), row(3, 3)])
    const saved: Array<[number, number]> = []
    const refresh = vi.fn(async () => {})
    const { rows, move } = useStageReorder({
      items: () => items.value,
      save: async (r, sortOrder) => {
        if (r.id === 1 && sortOrder === 2) throw new Error('boom')
        saved.push([r.id, sortOrder])
      },
      refresh,
      successMessage: () => 'Order saved',
    })
    await move(3, 0)
    expect(saved).toEqual([[3, 1], [3, 3]])
    expect(refresh).toHaveBeenCalledOnce()
    expect(errorMock).toHaveBeenCalledOnce()
    expect(rows.value.map(r => r.id)).toEqual([1, 2, 3])
  })
})
