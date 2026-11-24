import { Text, View } from 'react-native'
import { TAB_BAR_SPACE } from '@/features/tabs/floating-tab-bar'

export default function HomeScreen() {
  return (
    <View
      style={{ paddingBottom: TAB_BAR_SPACE }}
      className="flex-1 items-center justify-center bg-neutral-950"
    >
      <Text className="text-neutral-400">Início</Text>
    </View>
  )
}
