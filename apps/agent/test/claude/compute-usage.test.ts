import { describe, expect, it } from 'vitest'
import { computeUsage, type WeeklyUsage } from '../../src/claude/compute-usage'
import type { UsageEntry } from '../../src/claude/jsonl-ledger'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const NOW = Date.parse('2026-12-15T20:00:00Z')
const DAY_START = Date.parse('2026-12-15T03:00:00Z') // local midnight (UTC−3)

const entry = (key: string, ts: number, tokens = { input: 100, output: 200, cache: 700 }) =>
  ({
    key,
    ts,
    input: tokens.input,
    output: tokens.output,
    cacheCreation: tokens.cache,
  }) satisfies UsageEntry

const weekly = (overrides: Partial<WeeklyUsage> = {}): WeeklyUsage => ({
  utilization: 40,
  resetsAt: NOW + 2 * DAY,
  windowStartedAt: null,
  ...overrides,
})

const base = { entries: [] as UsageEntry[], weekly: null, hasJsonl: true, now: NOW }

describe('computeUsage', () => {
  it('sums input, output and cache creation (cache reads are not in the entry)', () => {
    const usage = computeUsage({ ...base, dayStart: DAY_START, entries: [entry('a', NOW - HOUR)] })
    expect(usage?.today.tokens).toBe(1000)
    expect(usage?.week.tokens).toBe(1000)
  })

  it('counts today from local midnight', () => {
    const entries = [entry('yesterday', DAY_START - 1), entry('today', DAY_START)]
    const usage = computeUsage({ ...base, dayStart: DAY_START, entries })
    expect(usage?.today.tokens).toBe(1000)
    expect(usage?.week.tokens).toBe(2000)
  })

  it('uses the last 7 days as the week without the official window', () => {
    const entries = [entry('out', NOW - 7 * DAY - 1), entry('in', NOW - 7 * DAY)]
    expect(computeUsage({ ...base, dayStart: DAY_START, entries })?.week.tokens).toBe(1000)
  })

  it('starts the week at resets_at − 7 days', () => {
    const start = NOW + 2 * DAY - 7 * DAY
    const entries = [entry('out', start - 1), entry('in', start)]
    const usage = computeUsage({ ...base, dayStart: DAY_START, entries, weekly: weekly() })
    expect(usage?.week.tokens).toBe(1000)
  })

  it('prefers the window start reported by the endpoint', () => {
    const start = NOW - 3 * DAY
    const entries = [entry('out', start - 1), entry('in', start)]
    const usage = computeUsage({
      ...base,
      dayStart: DAY_START,
      entries,
      weekly: weekly({ windowStartedAt: start }),
    })
    expect(usage?.week.tokens).toBe(1000)
  })

  it('estimates today as its share of the weekly percentage', () => {
    const entries = [
      entry('today', NOW - HOUR),
      entry('a', NOW - 2 * DAY),
      entry('b', NOW - 3 * DAY),
    ]
    const usage = computeUsage({ ...base, dayStart: DAY_START, entries, weekly: weekly() })
    expect(usage?.week.percent).toBe(40)
    expect(usage?.today.percent).toBeCloseTo(40 / 3)
  })

  it('counts only this window in today’s share when the week reset after midnight', () => {
    const windowStart = DAY_START + 15 * HOUR // reset at 18:00 local, today
    const entries = [entry('before-reset', windowStart - HOUR), entry('after-reset', windowStart)]
    const usage = computeUsage({
      ...base,
      dayStart: DAY_START,
      entries,
      weekly: weekly({ utilization: 2, windowStartedAt: windowStart }),
    })
    expect(usage?.today).toEqual({ tokens: 2000, percent: 2 })
    expect(usage?.week).toEqual({ tokens: 1000, percent: 2 })
  })

  it('reports no percentage without the weekly usage', () => {
    const usage = computeUsage({ ...base, dayStart: DAY_START, entries: [entry('a', NOW - HOUR)] })
    expect(usage?.today.percent).toBeNull()
    expect(usage?.week.percent).toBeNull()
  })

  it('reports no tokens without transcripts, keeping the official percentage', () => {
    const usage = computeUsage({ ...base, dayStart: DAY_START, hasJsonl: false, weekly: weekly() })
    expect(usage).toEqual({
      today: { tokens: null, percent: 0 },
      week: { tokens: null, percent: 40 },
    })
  })

  it('shows zero tokens when only claude.ai was used this week', () => {
    const usage = computeUsage({ ...base, dayStart: DAY_START, weekly: weekly({ utilization: 9 }) })
    expect(usage).toEqual({ today: { tokens: 0, percent: 0 }, week: { tokens: 0, percent: 9 } })
  })

  it('hides the card without any source', () => {
    expect(computeUsage({ ...base, dayStart: DAY_START, hasJsonl: false })).toBeNull()
  })

  it('hides the card without usage this week', () => {
    const stale = [entry('old', NOW - 8 * DAY)]
    expect(computeUsage({ ...base, dayStart: DAY_START, entries: stale })).toBeNull()
    expect(
      computeUsage({ ...base, dayStart: DAY_START, weekly: weekly({ utilization: 0 }) }),
    ).toBeNull()
  })
})
