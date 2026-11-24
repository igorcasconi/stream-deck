/** Pure geometry for dragging buttons over a deck page. Matches DeckGrid's `p-4` / `gap-3`. */
import type { Grid } from '@/features/profiles/grid-layout'

export const PAGE_PADDING = 16
export const SLOT_GAP = 12
/** Distance from the pager's left/right edge where a held drag switches page. */
export const EDGE_ZONE = 40

export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export type EdgeZone = -1 | 0 | 1

const track = (length: number, count: number) =>
  (length - 2 * PAGE_PADDING - (count - 1) * SLOT_GAP) / count

export const slotSize = ({ width, height }: Size, { rows, cols }: Grid): Size => ({
  width: track(width, cols),
  height: track(height, rows),
})

/** Nearest cell along one axis; gaps split between neighbours, padding snaps to the edge cell. */
const cellAt = (offset: number, cell: number, count: number) => {
  const index = Math.floor((offset - PAGE_PADDING + SLOT_GAP / 2) / (cell + SLOT_GAP))
  return Math.min(Math.max(index, 0), count - 1)
}

/** Row-major slot under `point` (relative to the page area), or null outside the area. */
export const slotFromPoint = ({ x, y }: Point, area: Size, grid: Grid): number | null => {
  if (x < 0 || y < 0 || x > area.width || y > area.height) return null
  const cell = slotSize(area, grid)
  return cellAt(y, cell.height, grid.rows) * grid.cols + cellAt(x, cell.width, grid.cols)
}

/** -1 near the left edge, 1 near the right edge, 0 elsewhere (`x` relative to the pager). */
export const edgeZone = (x: number, width: number): EdgeZone => {
  'worklet'
  if (width <= 0) return 0
  if (x < EDGE_ZONE) return -1
  if (x > width - EDGE_ZONE) return 1
  return 0
}
