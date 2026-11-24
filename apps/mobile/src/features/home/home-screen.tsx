import { View } from 'react-native'
import {
  useAudioState,
  useConnectionStatus,
  useMetricsHistory,
} from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import { formatMemory, formatPercent, ratioPercent } from '@/features/status-bar/format'
import { TAB_BAR_SPACE } from '@/features/tabs/floating-tab-bar'
import { MetricCard } from './metric-card'
import { MuteButton } from './mute-button'
import { useToggleMute } from './use-toggle-mute'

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

const ICONS = {
  input: { on: 'mic', muted: 'mic_off' },
  output: { on: 'volume_up', muted: 'volume_off' },
} as const

function MuteControls({ profileId }: { profileId: ProfileId }) {
  const online = useConnectionStatus(profileId) === 'online'
  const audio = useAudioState(profileId)
  const { pending, setMuted } = useToggleMute(profileId)
  const inputMuted = audio?.inputMuted ?? null
  const outputMuted = audio?.outputMuted ?? null

  return (
    <View className="w-32 gap-4">
      <MuteButton
        label="Microfone"
        icon={ICONS.input}
        muted={inputMuted === true}
        // null = no state yet, or no input device whose volume can be changed
        disabled={!online || inputMuted === null || pending !== null}
        onPress={() => inputMuted !== null && setMuted('input', !inputMuted)}
      />
      <MuteButton
        label="Som"
        icon={ICONS.output}
        muted={outputMuted === true}
        disabled={!online || outputMuted === null || pending !== null}
        onPress={() => outputMuted !== null && setMuted('output', !outputMuted)}
      />
    </View>
  )
}

export function HomeScreen({ profileId }: { profileId: ProfileId }) {
  return (
    <View style={{ paddingBottom: TAB_BAR_SPACE }} className="flex-1 gap-4 bg-neutral-950 p-4">
      <MetricCharts profileId={profileId} />
      <View className="flex-1 flex-row justify-end gap-4">
        <MuteControls profileId={profileId} />
      </View>
    </View>
  )
}
