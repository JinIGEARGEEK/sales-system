// Where the viewer was on a phone Kanban board: the lane on screen, and how
// far that lane was scrolled when a card was opened. Kept per page for the
// tab's session, so going back from a record lands on the same spot.
export interface BoardPlace {
  lane: string
  top: number
}

const storageKey = (page: string) => `board-place:${page}`

export const readBoardPlace = (page: string): BoardPlace | null => {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(storageKey(page)) ?? 'null')
    return typeof parsed?.lane === 'string' ? { lane: parsed.lane, top: Number(parsed.top) || 0 } : null
  } catch {
    return null
  }
}

export const saveBoardPlace = (page: string, place: BoardPlace) => {
  try {
    sessionStorage.setItem(storageKey(page), JSON.stringify(place))
  } catch {
    // Storage off or full: the board just opens at its first lane.
  }
}
