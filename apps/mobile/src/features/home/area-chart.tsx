import { useState } from 'react'
import { View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import type { ChartSize } from './chart-path'
import { chartPaths } from './chart-path'

interface AreaChartProps {
  /** Percentages (0–100), oldest first. */
  values: readonly number[]
  color: string
}

/** Fills its parent: the size comes from layout, so cards can grow with the screen. */
export function AreaChart({ values, color }: AreaChartProps) {
  const [size, setSize] = useState<ChartSize>({ width: 0, height: 0 })
  const { line, area } = chartPaths(values, size)

  return (
    <View
      testID="area-chart"
      className="flex-1"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout
        setSize({ width, height })
      }}
    >
      <Svg width={size.width} height={size.height}>
        <Path testID="area-chart-fill" d={area} fill={color} fillOpacity={0.25} />
        <Path testID="area-chart-line" d={line} stroke={color} strokeWidth={2} fill="none" />
      </Svg>
    </View>
  )
}
