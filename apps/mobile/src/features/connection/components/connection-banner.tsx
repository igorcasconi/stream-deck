import { router } from 'expo-router'
import { Text, View } from 'react-native'
import type { ConnectionStatus } from '../store'
import { ActionButton } from './action-button'

const MESSAGES: Partial<Record<ConnectionStatus, string>> = {
  offline: 'Sem conexão com o computador. Confira o Wi-Fi e se o agente está rodando.',
  // Agent stopped or its IP changed: retries keep failing, so offer the re-scan right away
  reconnecting: 'Reconectando ao computador… Se o IP dele mudou, escaneie o QR de novo.',
  unauthorized: 'O computador recusou o pareamento. Escaneie o QR de novo.',
}

export function ConnectionBanner({ status }: { status: ConnectionStatus }) {
  const message = MESSAGES[status]
  if (!message) return null

  return (
    <View accessibilityRole="alert" className="flex-row items-center gap-4 bg-red-950 px-4 py-2">
      <Text className="flex-1 text-red-100">{message}</Text>
      <ActionButton label="Re-escanear QR" onPress={() => router.push('/pair')} />
    </View>
  )
}
