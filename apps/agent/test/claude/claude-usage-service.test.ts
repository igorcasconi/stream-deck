import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CLAUDE_USAGE_INTERVAL_MS } from '@stream-deck/shared'
import { createClaudeUsageService } from '../../src/claude/claude-usage-service'
import type { JsonlLedger, UsageEntry } from '../../src/claude/jsonl-ledger'

const NOW = Date.parse('2026-12-15T20:00:00Z')

const entry = (key: string, input: number): UsageEntry => ({
  key,
  ts: NOW - 60_000,
  input,
  output: 0,
  cacheCreation: 0,
})

// In-memory ledger: tests change `items` / `hasJsonl` to simulate new transcript lines
const fakeLedger = () => {
  const state = { items: [entry('a', 100)], hasJsonl: true }
  return Object.assign(state, {
    refresh: vi.fn<JsonlLedger['refresh']>(async () => state.hasJsonl),
    entries: () => state.items,
    prune: vi.fn<JsonlLedger['prune']>(),
  })
}

const flush = () => vi.advanceTimersByTimeAsync(0)

describe('createClaudeUsageService', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // A replayed null would hide the card a restarted agent's client still shows dimmed
  it('has nothing to replay before the first read', () => {
    const service = createClaudeUsageService({ onChange: vi.fn(), ledger: fakeLedger() })
    expect(service.snapshot()).toBeNull()
  })

  it('replays a read that found no usage', async () => {
    const ledger = fakeLedger()
    ledger.items = []
    const service = createClaudeUsageService({ onChange: vi.fn(), ledger })
    service.start()
    await flush()
    expect(service.snapshot()).toEqual({ type: 'claude.usage', usage: null })
  })

  it('emits the usage right away, then only when it changes', async () => {
    const onChange = vi.fn()
    const ledger = fakeLedger()
    const stop = createClaudeUsageService({ onChange, ledger }).start()
    await flush()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({
      type: 'claude.usage',
      usage: { today: { tokens: 100, percent: null }, week: { tokens: 100, percent: null } },
    })

    await vi.advanceTimersByTimeAsync(CLAUDE_USAGE_INTERVAL_MS)
    expect(ledger.refresh).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenCalledTimes(1)

    ledger.items = [...ledger.items, entry('b', 50)]
    await vi.advanceTimersByTimeAsync(CLAUDE_USAGE_INTERVAL_MS)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange.mock.calls[1]?.[0].usage.week.tokens).toBe(150)
    stop()
  })

  it('keeps the latest usage for clients that join later', async () => {
    const service = createClaudeUsageService({ onChange: vi.fn(), ledger: fakeLedger() })
    const stop = service.start()
    await flush()
    expect(service.snapshot()?.usage?.week.tokens).toBe(100)
    stop()
  })

  it('reads the transcripts from the week start and prunes older entries', async () => {
    const ledger = fakeLedger()
    const stop = createClaudeUsageService({ onChange: vi.fn(), ledger }).start()
    await flush()
    const weekStart = NOW - 7 * 24 * 3_600_000
    expect(ledger.refresh).toHaveBeenCalledWith(weekStart)
    expect(ledger.prune).toHaveBeenCalledWith(weekStart)
    stop()
  })

  it('stops reading after stop, and drops a read that was in flight', async () => {
    const onChange = vi.fn()
    const ledger = fakeLedger()
    let release = () => {}
    ledger.refresh.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (release = () => resolve(true))),
    )
    const stop = createClaudeUsageService({ onChange, ledger }).start()
    stop()
    release()
    await vi.advanceTimersByTimeAsync(CLAUDE_USAGE_INTERVAL_MS * 3)
    expect(onChange).not.toHaveBeenCalled()
    expect(ledger.refresh).toHaveBeenCalledTimes(1)
  })

  it('logs a failed read and tries again on the next tick', async () => {
    const log = vi.fn()
    const onChange = vi.fn()
    const ledger = fakeLedger()
    ledger.refresh.mockRejectedValueOnce(new Error('EACCES'))
    const stop = createClaudeUsageService({ onChange, ledger, log }).start()
    await flush()
    expect(log).toHaveBeenCalledWith(expect.stringContaining('EACCES'))
    expect(onChange).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(CLAUDE_USAGE_INTERVAL_MS)
    expect(onChange).toHaveBeenCalledTimes(1)
    stop()
  })

  it('emits null when the card must hide', async () => {
    const onChange = vi.fn()
    const ledger = fakeLedger()
    const service = createClaudeUsageService({ onChange, ledger })
    const stop = service.start()
    await flush()
    ledger.hasJsonl = false
    await vi.advanceTimersByTimeAsync(CLAUDE_USAGE_INTERVAL_MS)
    expect(onChange).toHaveBeenLastCalledWith({ type: 'claude.usage', usage: null })
    stop()
  })

  it('adds the official weekly percentage when available', async () => {
    const onChange = vi.fn()
    const weekly = vi.fn(async () => ({
      utilization: 40,
      resetsAt: NOW + 86_400_000,
      windowStartedAt: null,
    }))
    const stop = createClaudeUsageService({ onChange, ledger: fakeLedger(), weekly }).start()
    await flush()
    expect(onChange.mock.calls[0]?.[0].usage).toEqual({
      today: { tokens: 100, percent: 40 },
      week: { tokens: 100, percent: 40 },
    })
    stop()
  })
})
