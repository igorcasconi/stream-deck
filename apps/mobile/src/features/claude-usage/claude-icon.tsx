import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { CLAUDE_ORANGE } from './colors'

const RAYS = 10
const OUTER = 12
const INNER = 3

// Starburst in a 24×24 box: alternating outer tips and inner corners around the center
const STAR_PATH = `${Array.from({ length: RAYS * 2 }, (_, i) => {
  const radius = i % 2 === 0 ? OUTER : INNER
  const angle = (Math.PI * i) / RAYS - Math.PI / 2
  const x = (12 + radius * Math.cos(angle)).toFixed(2)
  const y = (12 + radius * Math.sin(angle)).toFixed(2)
  return `${i === 0 ? 'M' : 'L'}${x} ${y}`
}).join(' ')} Z`

export function ClaudeIcon({ size = 16 }: { size?: number }) {
  return (
    <View
      testID="claude-icon"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path testID="claude-icon-path" d={STAR_PATH} fill={CLAUDE_ORANGE} />
      </Svg>
    </View>
  )
}
