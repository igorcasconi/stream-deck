import { Text, View } from 'react-native'
import { AreaChart } from './area-chart'

const CHART_HEIGHT = 72

interface MetricCardProps {
  title: string
  value: string
  /** Percentages, oldest first. */
  series: readonly number[]
  color: string
  /** Offline: keep the last chart visible but faded. */
  dimmed: boolean
}

export function MetricCard({ title, value, series, color, dimmed }: MetricCardProps) {
  return (
    <View
      accessibilityLabel={`${title} ${value}`}
      style={{ opacity: dimmed ? 0.4 : 1 }}
      className="flex-1 gap-2 rounded-2xl bg-neutral-900 p-4"
    >
      <View className="flex-row items-baseline justify-between">
        <Text className="text-sm font-semibold text-neutral-400">{title}</Text>
        <Text className="text-xl font-bold text-white">{value}</Text>
      </View>
      <AreaChart values={series} color={color} height={CHART_HEIGHT} />
    </View>
  )
}
