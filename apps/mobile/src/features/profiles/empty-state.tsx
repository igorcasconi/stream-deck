import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'

export function EmptyState() {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-neutral-950 px-8">
      <Text className="text-xl font-bold text-white">Nenhum computador pareado</Text>
      <Text className="max-w-md text-center text-neutral-400">
        Rode o agente no seu PC e escaneie o QR exibido para criar seu primeiro perfil.
      </Text>
      <ActionButton label="Parear PC" onPress={() => router.push('/pair')} />
    </View>
  )
}
