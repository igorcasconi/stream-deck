import type { AndroidSymbol } from 'expo-symbols'
import { SymbolView } from 'expo-symbols'
import { Pressable, Text } from 'react-native'

interface MuteButtonProps {
  label: string
  icon: { on: AndroidSymbol; muted: AndroidSymbol }
  muted: boolean
  disabled: boolean
  onPress: () => void
}

export function MuteButton({ label, icon, muted, disabled, onPress }: MuteButtonProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: muted, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ opacity: disabled ? 0.4 : 1 }}
      className={`flex-1 items-center justify-center gap-1 rounded-2xl px-4 ${
        muted ? 'bg-red-600' : 'bg-neutral-800 active:bg-neutral-700'
      }`}
    >
      <SymbolView name={{ android: muted ? icon.muted : icon.on }} size={28} tintColor="#ffffff" />
      <Text className="text-xs font-semibold text-white">{label}</Text>
    </Pressable>
  )
}
