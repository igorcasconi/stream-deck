import { Linking, Text, View } from 'react-native'
import { ActionButton } from './action-button'

interface CameraPermissionDeniedProps {
  onCancel: () => void
}

export function CameraPermissionDenied({ onCancel }: CameraPermissionDeniedProps) {
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-neutral-950 px-8">
      <Text className="text-xl font-bold text-white">Câmera necessária</Text>
      <Text className="max-w-md text-center text-neutral-400">
        O app usa a câmera só para escanear o QR de pareamento exibido pelo agente no computador.
        Permita o acesso à câmera nas configurações do Android.
      </Text>
      <View className="flex-row gap-3">
        <ActionButton label="Abrir configurações" onPress={() => Linking.openSettings()} />
        <ActionButton label="Voltar" onPress={onCancel} />
      </View>
    </View>
  )
}
