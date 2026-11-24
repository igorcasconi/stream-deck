import { View } from 'react-native'
import { useConnection } from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import { Clock } from './clock'
import { MetricsView } from './metrics-view'
import { WeatherWidget } from './weather-widget'

interface StatusBarProps {
  profileId: ProfileId | null
}

export function StatusBar({ profileId }: StatusBarProps) {
  const { status, metrics } = useConnection(profileId)
  return (
    <View className="flex-row items-center justify-between bg-neutral-950 px-4 py-2">
      <Clock />
      <WeatherWidget />
      <MetricsView status={status} metrics={metrics} />
    </View>
  )
}
