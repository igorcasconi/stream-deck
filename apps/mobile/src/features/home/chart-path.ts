export interface ChartSize {
  width: number
  height: number
}

export interface ChartPaths {
  /** Stroke along the samples. */
  line: string
  /** `line` closed down to the baseline, for the filled area. */
  area: string
}

const EMPTY: ChartPaths = { line: '', area: '' }

const round = (n: number) => Math.round(n * 10) / 10

/**
 * SVG paths for `values` on a fixed `slots`-wide timeline: the newest value sits on the right
 * edge, so a short history grows in from the right instead of stretching across the chart.
 */
export const chartPaths = (
  values: readonly number[],
  { width, height }: ChartSize,
  { max = 100, slots = 30 }: { max?: number; slots?: number } = {},
): ChartPaths => {
  const visible = values.slice(-slots)
  if (visible.length < 2 || width <= 0 || height <= 0) return EMPTY

  const step = width / (slots - 1)
  const points = visible.map((value, i) => ({
    x: round(width - (visible.length - 1 - i) * step),
    y: round(height - (Math.min(Math.max(value, 0), max) / max) * height),
  }))
  const line = points.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ')
  const first = points[0]
  const last = points[points.length - 1]
  return { line, area: `${line} L${last.x} ${height} L${first.x} ${height} Z` }
}
