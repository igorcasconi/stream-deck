import type { TabTriggerSlotProps } from 'expo-router/ui'
import type { AndroidSymbol } from 'expo-symbols'
import { SymbolView } from 'expo-symbols'
import { Pressable } from 'react-native'

const ICON_COLOR = { focused: '#ffffff', idle: '#a3a3a3' } as const // white / neutral-400

// `ref` is typed against the View class; at runtime it is forwarded through `...props`
interface TabButtonProps extends Omit<TabTriggerSlotProps, 'ref'> {
  icon: AndroidSymbol
  label: string
}

// Rendered through `<TabTrigger asChild>`, which injects `isFocused`, `href` and the press handler
export function TabButton({
  icon,
  label,
  isFocused = false,
  href: _href,
  ...props
}: TabButtonProps) {
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: isFocused }}
      className={`rounded-full px-5 py-3 ${isFocused ? 'bg-white/20' : ''}`}
    >
      <SymbolView
        name={{ android: icon }}
        size={24}
        tintColor={isFocused ? ICON_COLOR.focused : ICON_COLOR.idle}
      />
    </Pressable>
  )
}
