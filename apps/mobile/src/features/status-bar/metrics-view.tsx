import type { Metrics } from '@stream-deck/shared'
import { Text, View } from 'react-native'
import type { ConnectionStatus } from '@/features/connection/store'
import { formatMemory, formatPercent } from './format'

const PLACEHOLDER = '—'

interface MetricsViewProps {
  status: ConnectionStatus
  metrics: Metrics | null
}

interface MetricProps {
  label: string
  value: string
}

function Metric({ label, value }: MetricProps) {
  return (
    <View className="flex-row items-baseline gap-1">
      <Text className="text-neutral-400">{label}</Text>
      <Text className="text-white">{value}</Text>
    </View>
  )
}

function OfflineIndicator() {
  return (
    <View accessibilityLabel="Offline" className="flex-row items-center gap-1">
      <View className="h-2 w-2 rounded-full bg-red-500" />
      <Text className="text-neutral-400">Offline</Text>
    </View>
  )
}

export function MetricsView({ status, metrics }: MetricsViewProps) {
  if (status !== 'online' || !metrics) {
    return (
      <View className="flex-row items-center gap-4">
        <Metric label="CPU" value={PLACEHOLDER} />
        <Metric label="RAM" value={PLACEHOLDER} />
        <OfflineIndicator />
      </View>
    )
  }
  return (
    <View className="flex-row items-center gap-4">
      <Metric label="CPU" value={formatPercent(metrics.cpu)} />
      <Metric label="RAM" value={formatMemory(metrics.memUsed, metrics.memTotal)} />
    </View>
  )
}
