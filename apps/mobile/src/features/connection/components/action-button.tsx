import { Pressable, Text } from 'react-native'

interface ActionButtonProps {
  label: string
  onPress: () => void
}

export function ActionButton({ label, onPress }: ActionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      className="rounded-lg bg-neutral-800 px-5 py-3 active:bg-neutral-700"
    >
      <Text className="text-center font-semibold text-white">{label}</Text>
    </Pressable>
  )
}
