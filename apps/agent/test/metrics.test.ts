import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { METRICS_INTERVAL_MS, metricsSchema } from '@stream-deck/shared'
import { startSampling, type MetricsSource } from '../src/metrics'

const GB = 1024 ** 3

const makeSource = (loads: number[] = [99, 10, 20, 30]): MetricsSource => {
  const queue = [...loads]
  return {
    currentLoad: vi.fn(async () => ({ currentLoad: queue.shift() ?? 0 })),
    mem: vi.fn(async () => ({ active: 4 * GB, used: 15 * GB, total: 16 * GB })),
  }
}

describe('startSampling', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('emits a valid sample every 2s', async () => {
    const onSample = vi.fn()
    const stop = startSampling(onSample, makeSource())

    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS - 1)
    expect(onSample).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(onSample).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS * 2)
    expect(onSample).toHaveBeenCalledTimes(3)
    onSample.mock.calls.forEach(([sample]) => expect(metricsSchema.parse(sample)).toEqual(sample))
    stop()
  })

  it('stops emitting after stop is called', async () => {
    const onSample = vi.fn()
    const stop = startSampling(onSample, makeSource())

    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS)
    stop()
    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS * 5)
    expect(onSample).toHaveBeenCalledTimes(1)
  })

  it('reports RAM from mem.active, not mem.used', async () => {
    const onSample = vi.fn()
    const stop = startSampling(onSample, makeSource())

    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS)
    expect(onSample).toHaveBeenCalledWith(
      expect.objectContaining({ memUsed: 4 * GB, memTotal: 16 * GB }),
    )
    stop()
  })

  it('discards the first CPU sample', async () => {
    const onSample = vi.fn()
    const stop = startSampling(onSample, makeSource([99, 10, 20]))

    await vi.advanceTimersByTimeAsync(METRICS_INTERVAL_MS * 2)
    expect(onSample.mock.calls.map(([sample]) => sample.cpu)).toEqual([10, 20])
    stop()
  })
})
