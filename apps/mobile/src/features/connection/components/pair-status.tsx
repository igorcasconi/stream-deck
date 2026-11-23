import { ActivityIndicator, Text, View } from 'react-native'
import { PAIR_ERROR_MESSAGES } from '../pair-messages'
import type { PairScanState } from '../use-pair-scan'
import { ActionButton } from './action-button'

interface PairStatusProps {
  state: PairScanState
  onRetry: () => void
}

export function PairStatus({ state, onRetry }: PairStatusProps) {
  if (state.status === 'pairing') {
    return (
      <View className="flex-row items-center gap-3">
        <ActivityIndicator color="white" />
        <Text className="text-white">Conectando ao computador…</Text>
      </View>
    )
  }
  if (state.status === 'error') {
    return (
      <View className="gap-3">
        <Text accessibilityRole="alert" className="text-red-400">
          {PAIR_ERROR_MESSAGES[state.error]}
        </Text>
        <ActionButton label="Escanear novamente" onPress={onRetry} />
      </View>
    )
  }
  return <Text className="text-neutral-400">Aponte a câmera para o QR exibido pelo agente.</Text>
}
