import type { ReactNode } from 'react'
import Animated, { useAnimatedStyle } from 'react-native-reanimated'
import type { Size } from './drop-target'
import type { DeckDrag } from './use-deck-drag'

interface DragOverlayProps {
  drag: DeckDrag
  /** Size of one slot, so the lifted button keeps its grid size. */
  size: Size
  children: ReactNode
}

/** The lifted button following the finger above every page, so it survives page turns. */
export function DragOverlay({ drag: { pointer, grab, bounds }, size, children }: DragOverlayProps) {
  const follow = useAnimatedStyle(() => {
    const finger = pointer.get()
    const offset = grab.get()
    const area = bounds.get()
    return {
      left: finger.x - offset.x - area.x,
      top: finger.y - offset.y - area.y,
    }
  })

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          position: 'absolute',
          width: size.width,
          height: size.height,
          opacity: 0.9,
          transform: [{ scale: 1.08 }],
        },
        follow,
      ]}
    >
      {children}
    </Animated.View>
  )
}
