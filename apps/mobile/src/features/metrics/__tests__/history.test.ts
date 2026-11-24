import type { Metrics } from '@stream-deck/shared'
import { createConnectionStore } from '@/features/connection/store'
import { HISTORY_WINDOW_MS, appendSample } from '../history'

const sample = (ts: number, cpu = 10): Metrics => ({ cpu, memUsed: 1, memTotal: 2, ts })

describe('appendSample', () => {
  it('keeps only the samples inside the window ending at the new one', () => {
    // 31 samples 2 s apart: the first one falls exactly 60 s before the last and is dropped
    const history = Array.from({ length: 31 }, (_, i) => sample(i * 2000)).reduce<Metrics[]>(
      (list, entry) => appendSample(list, entry),
      [],
    )
    expect(history).toHaveLength(30)
    expect(history[0].ts).toBe(2000)
    expect(history.at(-1)?.ts).toBe(60_000)
  })

  it('does not mutate the previous history', () => {
    const before = [sample(0)]
    appendSample(before, sample(HISTORY_WINDOW_MS + 1))
    expect(before).toEqual([sample(0)])
  })
})

describe('connection store history', () => {
  it('records each metrics sample per profile', () => {
    const store = createConnectionStore()
    store.getState().setMetrics('a', sample(1000, 5))
    store.getState().setMetrics('a', sample(3000, 7))
    store.getState().setMetrics('b', sample(3000, 9))
    expect(store.getState().connections.a.history.map((m) => m.cpu)).toEqual([5, 7])
    expect(store.getState().connections.b.history.map((m) => m.cpu)).toEqual([9])
  })

  it('reset forgets the latest metrics but keeps the history', () => {
    const store = createConnectionStore()
    store.getState().setMetrics('a', sample(1000))
    store.getState().reset('a')
    expect(store.getState().connections.a.metrics).toBeNull()
    expect(store.getState().connections.a.history).toEqual([sample(1000)])
  })

  it('starts empty for a profile that never received metrics', () => {
    const store = createConnectionStore()
    store.getState().setStatus('a', 'online')
    expect(store.getState().connections.a.history).toEqual([])
  })
})
