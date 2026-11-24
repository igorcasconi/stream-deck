import type { ReactNode } from 'react'
import { View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import type { SlotPosition } from '@/features/profiles/grid-layout'
import type { DeckButton } from '@/features/profiles/store'
import type { EdgeZone } from './drop-target'
import { edgeZone } from './drop-target'
import type { DeckDrag } from './use-deck-drag'

interface DraggableSlotProps {
  drag: DeckDrag
  position: SlotPosition
  button: DeckButton
  children: ReactNode
}

/** A filled slot in edit mode: panning it drags the button (shown by the pager's overlay). */
export function DraggableSlot({ drag, position, button, children }: DraggableSlotProps) {
  const { pointer, grab, bounds, start, edge, drop } = drag
  const zone = useSharedValue<EdgeZone>(0)
  const lifted = drag.session?.button.id === button.id

  const pan = usePanGesture({
    testID: `drag-${button.id}`,
    onActivate: (e) => {
      grab.set({ x: e.x, y: e.y })
      pointer.set({ x: e.absoluteX, y: e.absoluteY })
      scheduleOnRN(start, { from: position, button })
    },
    onUpdate: (e) => {
      pointer.set({ x: e.absoluteX, y: e.absoluteY })
      const area = bounds.get()
      const next = edgeZone(e.absoluteX - area.x, area.width)
      if (next === zone.get()) return
      zone.set(next)
      scheduleOnRN(edge, next)
    },
    onDeactivate: (e) => {
      zone.set(0)
      const point = e.canceled ? null : { x: e.absoluteX, y: e.absoluteY }
      scheduleOnRN(drop, position, point)
    },
  })

  return (
    <GestureDetector gesture={pan}>
      <View className={`flex-1 ${lifted ? 'opacity-30' : ''}`}>
        <View pointerEvents="none" className="flex-1">
          {children}
        </View>
      </View>
    </GestureDetector>
  )
}
