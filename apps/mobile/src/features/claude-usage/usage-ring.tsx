import { Text, View } from 'react-native'
import Svg, { Circle } from 'react-native-svg'
import { formatPercent } from '@/features/status-bar/format'
import { CLAUDE_ORANGE } from './colors'

const TRACK_COLOR = '#404040' // neutral-700

interface UsageRingProps {
  /** 0–100, may go above 100 (ring stays full); null = unknown. */
  percent: number | null
  size?: number
  strokeWidth?: number
}

export function UsageRing({ percent, size = 56, strokeWidth = 5 }: UsageRingProps) {
  const center = size / 2
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const filled = Math.min(Math.max(percent ?? 0, 0), 100) / 100
  const circle = { cx: center, cy: center, r: radius, strokeWidth, fill: 'none' }

  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle testID="usage-ring-track" {...circle} stroke={TRACK_COLOR} />
        {filled > 0 ? (
          <Circle
            testID="usage-ring-arc"
            {...circle}
            stroke={CLAUDE_ORANGE}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - filled)}
            // Starts at 12 o'clock, clockwise
            transform={`rotate(-90 ${center} ${center})`}
          />
        ) : null}
      </Svg>
      <Text className="text-sm font-bold text-white">
        {percent === null ? '—' : formatPercent(percent)}
      </Text>
    </View>
  )
}
