import { useEffect, useRef, useState } from 'react'
import type { SharedValue } from 'react-native-reanimated'
import { useSharedValue } from 'react-native-reanimated'
import type { Grid, SlotPosition } from '@/features/profiles/grid-layout'
import type { DeckButton } from '@/features/profiles/store'
import type { EdgeZone, Point, Size } from './drop-target'
import { slotFromPoint } from './drop-target'

/** How long a drag must stay near an edge before the pager turns a page (and again while held). */
export const EDGE_HOLD_MS = 500

export type Rect = Point & Size

export interface DragSession {
  from: SlotPosition
  button: DeckButton
}

export interface DeckDrag {
  session: DragSession | null
  /** Finger position in window coordinates. */
  pointer: SharedValue<Point>
  /** Where the finger grabbed the button, relative to the button. */
  grab: SharedValue<Point>
  /** Pager page area in window coordinates. */
  bounds: SharedValue<Rect>
  start: (session: DragSession) => void
  edge: (zone: EdgeZone) => void
  /** `point` is null when the drag was cancelled. */
  drop: (from: SlotPosition, point: Point | null) => void
}

interface DeckDragOptions {
  grid: Grid
  currentPage: () => number
  turnPage: (delta: EdgeZone) => void
  onMove: (from: SlotPosition, to: SlotPosition) => void
}

const samePosition = (a: SlotPosition, b: SlotPosition) => a.page === b.page && a.slot === b.slot

export function useDeckDrag({ grid, currentPage, turnPage, onMove }: DeckDragOptions): DeckDrag {
  const pointer = useSharedValue<Point>({ x: 0, y: 0 })
  const grab = useSharedValue<Point>({ x: 0, y: 0 })
  const bounds = useSharedValue<Rect>({ x: 0, y: 0, width: 0, height: 0 })
  const [session, setSession] = useState<DragSession | null>(null)
  const paging = useRef<ReturnType<typeof setInterval>>(undefined)

  const stopPaging = () => clearInterval(paging.current)
  useEffect(() => () => clearInterval(paging.current), [])

  const edge = (zone: EdgeZone) => {
    stopPaging()
    if (zone !== 0) paging.current = setInterval(() => turnPage(zone), EDGE_HOLD_MS)
  }

  const targetOf = (point: Point): SlotPosition | null => {
    const { x, y, width, height } = bounds.get()
    const slot = slotFromPoint({ x: point.x - x, y: point.y - y }, { width, height }, grid)
    return slot === null ? null : { page: currentPage(), slot }
  }

  const drop = (from: SlotPosition, point: Point | null) => {
    stopPaging()
    setSession(null)
    const to = point && targetOf(point)
    if (to && !samePosition(from, to)) onMove(from, to)
  }

  return { session, pointer, grab, bounds, start: setSession, edge, drop }
}
