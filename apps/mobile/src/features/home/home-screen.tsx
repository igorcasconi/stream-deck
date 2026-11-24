import { View } from 'react-native'
import { useConnectionStatus, useMetricsHistory } from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import { formatMemory, formatPercent, ratioPercent } from '@/features/status-bar/format'
import { TAB_BAR_SPACE } from '@/features/tabs/floating-tab-bar'
import { MetricCard } from './metric-card'

const COLORS = { cpu: '#3b82f6', ram: '#22c55e' } as const // blue-500 / green-500
const PLACEHOLDER = '—'

function MetricCharts({ profileId }: { profileId: ProfileId }) {
  const status = useConnectionStatus(profileId)
  const history = useMetricsHistory(profileId)
  const latest = history.at(-1)
  const dimmed = status !== 'online'

  return (
    <View className="flex-row gap-4">
      <MetricCard
        title="CPU"
        value={latest ? formatPercent(latest.cpu) : PLACEHOLDER}
        series={history.map((m) => m.cpu)}
        color={COLORS.cpu}
        dimmed={dimmed}
      />
      <MetricCard
        title="RAM"
        value={latest ? formatMemory(latest.memUsed, latest.memTotal) : PLACEHOLDER}
        series={history.map((m) => ratioPercent(m.memUsed, m.memTotal))}
        color={COLORS.ram}
        dimmed={dimmed}
      />
    </View>
  )
}

export function HomeScreen({ profileId }: { profileId: ProfileId }) {
  return (
    <View style={{ paddingBottom: TAB_BAR_SPACE }} className="flex-1 gap-4 bg-neutral-950 p-4">
      <MetricCharts profileId={profileId} />
    </View>
  )
}
