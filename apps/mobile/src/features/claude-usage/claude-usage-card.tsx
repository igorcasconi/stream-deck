import type { UsagePeriod } from '@stream-deck/shared'
import { Text, View } from 'react-native'
import { useClaudeUsage, useConnectionStatus } from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import { formatPercent } from '@/features/status-bar/format'
import { ClaudeIcon } from './claude-icon'
import { formatTokens } from './format-tokens'
import { UsageRing } from './usage-ring'

const PLACEHOLDER = '—'

function UsageBlock({ label, period }: { label: string; period: UsagePeriod }) {
  const percent = period.percent === null ? PLACEHOLDER : formatPercent(period.percent)
  const tokens = period.tokens === null ? PLACEHOLDER : formatTokens(period.tokens)

  return (
    <View
      accessible
      accessibilityLabel={`Claude ${label.toLowerCase()} ${percent}, ${tokens} tokens`}
      className="flex-1 flex-row items-center gap-2"
    >
      <UsageRing percent={period.percent} />
      <View>
        <Text className="text-sm text-neutral-400">{label}</Text>
        <Text className="text-base font-bold text-white">{tokens}</Text>
      </View>
    </View>
  )
}

export function ClaudeUsageCard({ profileId }: { profileId: ProfileId }) {
  const usage = useClaudeUsage(profileId)
  const online = useConnectionStatus(profileId) === 'online'
  if (!usage) return null

  return (
    <View
      testID="claude-usage-card"
      // Offline: keep the last values visible but faded, like the metric cards
      style={{ opacity: online ? 1 : 0.4 }}
      className="flex-1 flex-row items-center gap-2 rounded-2xl bg-neutral-900 p-3"
    >
      <UsageBlock label="Hoje" period={usage.today} />
      <UsageBlock label="Semana" period={usage.week} />
      <View className="absolute right-3 top-3">
        <ClaudeIcon />
      </View>
    </View>
  )
}
