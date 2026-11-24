/** Pure page/slot math for the deck grid. Pages are row-major arrays of `rows × cols` slots. */

export interface Grid {
  rows: number
  cols: number
}

export interface SlotPosition {
  page: number
  slot: number
}

export const GRID_LIMITS = { rows: { min: 1, max: 5 }, cols: { min: 1, max: 8 } } as const

export const pageSize = ({ rows, cols }: Grid) => rows * cols

export const emptyPage = <T>(size: number): (T | null)[] => Array.from({ length: size }, () => null)

export const isValidGrid = ({ rows, cols }: Grid): boolean =>
  Number.isInteger(rows) &&
  Number.isInteger(cols) &&
  rows >= GRID_LIMITS.rows.min &&
  rows <= GRID_LIMITS.rows.max &&
  cols >= GRID_LIMITS.cols.min &&
  cols <= GRID_LIMITS.cols.max

const isEmpty = <T>(page: readonly (T | null)[]) => page.every((slot) => slot === null)

/** Drops trailing empty pages, keeping at least one. */
export const trimPages = <T>(pages: (T | null)[][]): (T | null)[][] => {
  const lastUsed = pages.findLastIndex((page) => !isEmpty(page))
  return pages.slice(0, Math.max(lastUsed + 1, 1))
}

const chunk = <T>(items: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  )

/**
 * Lays the slots out again for a new page size, keeping each slot's linear position
 * (page by page, row-major): order and gaps are preserved and overflow moves to later pages.
 */
export const reflow = <T>(pages: (T | null)[][], size: number): (T | null)[][] => {
  const linear = pages.flat()
  const padded = linear.concat(emptyPage<T>((size - (linear.length % size)) % size))
  return trimPages(chunk(padded.length ? padded : emptyPage<T>(size), size))
}

export const isValidPosition = (
  { page, slot }: SlotPosition,
  pageCount: number,
  size: number,
): boolean =>
  Number.isInteger(page) &&
  Number.isInteger(slot) &&
  page >= 0 &&
  page <= pageCount &&
  slot >= 0 &&
  slot < size

/** Pages with room for `position`: a position one page past the end appends an empty page. */
const withPage = <T>(pages: (T | null)[][], { page }: SlotPosition, size: number) =>
  page < pages.length ? pages : [...pages, emptyPage<T>(size)]

export const slotAt = <T>(pages: (T | null)[][], { page, slot }: SlotPosition): T | null =>
  pages[page]?.[slot] ?? null

export const placeAt = <T>(
  pages: (T | null)[][],
  position: SlotPosition,
  item: T | null,
  size: number,
): (T | null)[][] =>
  withPage(pages, position, size).map((current, i) =>
    i === position.page ? current.with(position.slot, item) : current,
  )

/** Moves the item at `from` to `to`; an occupied target swaps places with it. */
export const moveSlot = <T>(
  pages: (T | null)[][],
  from: SlotPosition,
  to: SlotPosition,
  size: number,
): (T | null)[][] => {
  const moving = slotAt(pages, from)
  const target = slotAt(pages, to)
  const cleared = placeAt(pages, from, target, size)
  return trimPages(placeAt(cleared, to, moving, size))
}
