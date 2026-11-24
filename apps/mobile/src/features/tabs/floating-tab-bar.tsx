import { BlurView } from 'expo-blur'
import type { ComponentRef, RefObject } from 'react'
import type { ViewProps } from 'react-native'
import { View } from 'react-native'

/** Bottom space screens reserve so their last row stays reachable under the floating bar. */
export const TAB_BAR_SPACE = 80

interface FloatingTabBarProps extends ViewProps {
  /** Content behind the bar; Android blurs only what is inside this `BlurTargetView`. */
  blurTarget: RefObject<ComponentRef<typeof View> | null>
}

// Rendered through `<TabList asChild>`: receives the list props and the tab triggers as children
export function FloatingTabBar({ blurTarget, children, ...props }: FloatingTabBarProps) {
  return (
    <View
      {...props}
      className="absolute bottom-3 self-center overflow-hidden rounded-full border border-white/15"
    >
      <BlurView
        blurTarget={blurTarget}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={40}
        tint="dark"
        style={{
          flexDirection: 'row',
          gap: 4,
          padding: 4,
          backgroundColor: 'rgba(255,255,255,0.08)',
        }}
      >
        {children}
      </BlurView>
    </View>
  )
}
