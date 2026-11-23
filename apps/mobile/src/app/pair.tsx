import { CameraView, useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { Text, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'
import { CameraPermissionDenied } from '@/features/connection/components/camera-permission-denied'
import { PairStatus } from '@/features/connection/components/pair-status'
import { usePairScan } from '@/features/connection/use-pair-scan'

const leave = () => {
  if (router.canGoBack()) return router.back()
  router.replace('/')
}

function Scanner() {
  const { state, onScan, retry } = usePairScan({ onPaired: leave })

  return (
    <View className="flex-1 flex-row bg-neutral-950">
      <View className="flex-1 overflow-hidden">
        <CameraView
          style={{ flex: 1 }}
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => onScan(data)}
        />
      </View>
      <View className="w-80 justify-center gap-6 p-6">
        <Text className="text-2xl font-bold text-white">Parear computador</Text>
        <PairStatus state={state} onRetry={retry} />
        <ActionButton label="Cancelar" onPress={leave} />
      </View>
    </View>
  )
}

export default function PairScreen() {
  const [permission, requestPermission] = useCameraPermissions()
  const status = permission?.status

  useEffect(() => {
    if (status === 'undetermined') requestPermission()
  }, [status, requestPermission])

  if (permission?.granted) return <Scanner />
  if (status === 'denied') return <CameraPermissionDenied onCancel={leave} />
  return <View className="flex-1 bg-neutral-950" />
}
