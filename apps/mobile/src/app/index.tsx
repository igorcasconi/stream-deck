import { PROTOCOL_VERSION } from '@stream-deck/shared'
import { Text, View } from 'react-native'

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-neutral-950">
      <Text className="text-2xl font-bold text-white">Stream Deck</Text>
      <Text className="text-neutral-400">Protocolo v{PROTOCOL_VERSION}</Text>
    </View>
  )
}
