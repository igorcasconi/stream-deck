import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { ChartSize } from './chart-path'
import { chartPaths } from './chart-path'

interface AreaChartProps {
  /** Percentages (0–100), oldest first. */
  values: readonly number[]
  color: string
  height: number
}

export function AreaChart({ values, color, height }: AreaChartProps) {
  const [size, setSize] = useState<ChartSize>({ width: 0, height })
  const { line, area } = chartPaths(values, size)

  return (
    <View
      testID="area-chart"
      style={{ height }}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height })}
    >
      <Svg width={size.width} height={height}>
        <Path testID="area-chart-fill" d={area} fill={color} fillOpacity={0.25} />
        <Path testID="area-chart-line" d={line} stroke={color} strokeWidth={2} fill="none" />
      </Svg>
    </View>
  )
}
