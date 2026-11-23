import { BACKOFF_MAX_MS, backoffDelay } from '../backoff'

describe('backoffDelay', () => {
  it('doubles from 1s and caps at 30s without jitter', () => {
    const delays = Array.from({ length: 8 }, (_, attempt) => backoffDelay(attempt, () => 0.5))
    expect(delays).toEqual([1000, 2000, 4000, 8000, 16_000, 30_000, 30_000, 30_000])
  })

  it('applies ±20% jitter and never exceeds the cap', () => {
    expect(backoffDelay(0, () => 0)).toBe(800)
    expect(backoffDelay(0, () => 0.999_999)).toBe(1200)
    expect(backoffDelay(10, () => 0)).toBe(24_000)
    expect(backoffDelay(10, () => 0.999_999)).toBe(BACKOFF_MAX_MS)
  })
})
