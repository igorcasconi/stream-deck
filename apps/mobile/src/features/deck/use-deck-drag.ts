import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { HostInstance } from 'react-native'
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
  /** Page area resized (pager `onLayout`): stores the size and re-measures its window position. */
  layout: (size: Size) => void
  edge: (zone: EdgeZone) => void
  /** `point` is null when the drag was cancelled. */
  drop: (from: SlotPosition, point: Point | null) => void
}

interface DeckDragOptions {
  /** The pager's page area, measured in window coordinates for hit-testing. */
  area: RefObject<HostInstance | null>
  grid: Grid
  currentPage: () => number
  turnPage: (delta: EdgeZone) => void
  onMove: (from: SlotPosition, to: SlotPosition) => void
}

const samePosition = (a: SlotPosition, b: SlotPosition) => a.page === b.page && a.slot === b.slot

const NO_RECT: Rect = { x: 0, y: 0, width: 0, height: 0 }

export function useDeckDrag({
  area,
  grid,
  currentPage,
  turnPage,
  onMove,
}: DeckDragOptions): DeckDrag {
  const pointer = useSharedValue<Point>({ x: 0, y: 0 })
  const grab = useSharedValue<Point>({ x: 0, y: 0 })
  const bounds = useSharedValue<Rect>(NO_RECT)
  // JS copy of `bounds`. Only whole values go to the shared value: an updater function passed
  // to `.set()` from JS runs on the UI runtime, where a plain (non-worklet) function fails.
  const rect = useRef<Rect>(NO_RECT)
  const [session, setSession] = useState<DragSession | null>(null)
  const paging = useRef<ReturnType<typeof setInterval>>(undefined)

  const stopPaging = () => clearInterval(paging.current)
  useEffect(() => () => clearInterval(paging.current), [])

  const edge = (zone: EdgeZone) => {
    stopPaging()
    if (zone !== 0) paging.current = setInterval(() => turnPage(zone), EDGE_HOLD_MS)
  }

  const publish = (patch: Partial<Rect>) => {
    rect.current = { ...rect.current, ...patch }
    bounds.set(rect.current)
  }

  const measure = () => area.current?.measureInWindow((x, y) => publish({ x, y }))

  const layout = (size: Size) => {
    publish(size)
    measure()
  }

  // Re-measure on every drag: content above the pager (e.g. the connection banner) can move it
  const start = (next: DragSession) => {
    measure()
    setSession(next)
  }

  const targetOf = (point: Point): SlotPosition | null => {
    const { x, y, width, height } = rect.current
    const slot = slotFromPoint({ x: point.x - x, y: point.y - y }, { width, height }, grid)
    return slot === null ? null : { page: currentPage(), slot }
  }

  const drop = (from: SlotPosition, point: Point | null) => {
    stopPaging()
    setSession(null)
    const to = point && targetOf(point)
    if (to && !samePosition(from, to)) onMove(from, to)
  }

  return { session, pointer, grab, bounds, start, layout, edge, drop }
}
