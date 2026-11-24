import { View } from 'react-native'

interface PageIndicatorProps {
  count: number
  current: number
}

export function PageIndicator({ count, current }: PageIndicatorProps) {
  if (count < 2) return null
  return (
    <View
      accessible
      accessibilityLabel={`Página ${current + 1} de ${count}`}
      className="flex-row justify-center gap-2 pb-2"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          className={`h-2 w-2 rounded-full ${i === current ? 'bg-neutral-200' : 'bg-neutral-700'}`}
        />
      ))}
    </View>
  )
}
