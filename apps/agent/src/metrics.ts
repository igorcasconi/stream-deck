import * as si from 'systeminformation'
import { METRICS_INTERVAL_MS, type Metrics } from '@stream-deck/shared'

export type MetricsSource = {
  currentLoad: () => Promise<{ currentLoad: number }>
  mem: () => Promise<{ active: number; total: number }>
}

const readMetrics = async (source: MetricsSource): Promise<Metrics> => {
  const [load, memory] = await Promise.all([source.currentLoad(), source.mem()])
  // `active` excludes reclaimable cache, which inflates `used` (notably on macOS)
  return { cpu: load.currentLoad, memUsed: memory.active, memTotal: memory.total, ts: Date.now() }
}

// Chained setTimeout (not setInterval): next read is scheduled only after the current one settles,
// so a slow read can never overlap the next one.
export const startSampling = (
  onSample: (metrics: Metrics) => void,
  source: MetricsSource = si,
): (() => void) => {
  let stopped = false
  let timer: NodeJS.Timeout | undefined

  const schedule = () => {
    if (stopped) return
    timer = setTimeout(() => void tick(), METRICS_INTERVAL_MS)
  }

  const tick = async () => {
    const sample = await readMetrics(source).catch(() => null)
    if (stopped) return
    if (sample) onSample(sample)
    schedule()
  }

  // First currentLoad() only primes the baseline (load since boot), so it is discarded
  void source
    .currentLoad()
    .catch(() => undefined)
    .finally(schedule)

  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
