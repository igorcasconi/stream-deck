import { PROTOCOL_VERSION } from '@stream-deck/shared'
import { Link } from 'expo-router'
import { Pressable, Text, View } from 'react-native'

export default function HomeScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-neutral-950">
      <Text className="text-2xl font-bold text-white">Stream Deck</Text>
      <Text className="text-neutral-400">Protocolo v{PROTOCOL_VERSION}</Text>
      <Link href="/pair" asChild>
        <Pressable className="rounded-lg bg-neutral-800 px-5 py-3 active:bg-neutral-700">
          <Text className="font-semibold text-white">Parear computador</Text>
        </Pressable>
      </Link>
    </View>
  )
}
