import { describe, expect, it, vi } from 'vitest'
import type { WeeklyUsage } from '../../src/claude/compute-usage'
import type { WeeklyUsageResult } from '../../src/claude/oauth-usage'
import {
  FALLBACK_CLAUDE_CODE_VERSION,
  createWeeklySource,
  installedClaudeVersion,
} from '../../src/claude/weekly-source'

const MIN = 60_000
const T0 = Date.parse('2026-12-15T20:00:00Z')

const usage = (utilization: number): WeeklyUsage => ({
  utilization,
  resetsAt: T0 + 3 * 24 * 60 * MIN,
  windowStartedAt: null,
})

const ok = (utilization: number): WeeklyUsageResult => ({ kind: 'ok', usage: usage(utilization) })

const setup = (results: WeeklyUsageResult[], token: string | null = 'tok') => {
  let time = T0
  const fetchUsage = vi.fn(async () => results.shift() ?? ok(1))
  const readToken = vi.fn(async () => token)
  const claudeVersion = vi.fn(async () => '2.1.400')
  const weekly = createWeeklySource({
    readToken,
    fetchUsage,
    claudeVersion,
    now: () => time,
    log: vi.fn(),
  })
  const at = (minutes: number) => {
    time = T0 + minutes * MIN
    return weekly()
  }
  return { at, fetchUsage, readToken, claudeVersion }
}

describe('createWeeklySource', () => {
  it('returns the official usage and keeps it through a failed fetch', async () => {
    const source = setup([ok(9), { kind: 'failed' }])
    await expect(source.at(0)).resolves.toEqual(usage(9))
    await expect(source.at(5)).resolves.toEqual(usage(9))
    expect(source.fetchUsage).toHaveBeenCalledTimes(2)
  })

  it('drops the kept usage once its window has reset', async () => {
    const source = setup([ok(9), { kind: 'failed' }])
    await source.at(0)
    await expect(source.at(3 * 24 * 60)).resolves.toBeNull()
  })

  it('backs off on rate limiting: 5, 10, 20, 30, 30 min, back to every tick after a success', async () => {
    const limited: WeeklyUsageResult = { kind: 'rate_limited' }
    const source = setup([limited, limited, limited, limited, limited, ok(9)])
    const fetchedAt: number[] = []
    for (let minute = 0; minute <= 130; minute += 5) {
      const before = source.fetchUsage.mock.calls.length
      await source.at(minute)
      if (source.fetchUsage.mock.calls.length > before) fetchedAt.push(minute)
    }
    // 429 at 0 → +5; at 5 → +10; at 15 → +20; at 35 → +30; at 65 → +30; ok at 95, then every tick
    expect(fetchedAt).toEqual([0, 5, 15, 35, 65, 95, 100, 105, 110, 115, 120, 125, 130])
  })

  it('waits 5 min after a success before calling the endpoint again (clients reconnecting)', async () => {
    const source = setup([ok(9), ok(10)])
    await source.at(0)
    await expect(source.at(1)).resolves.toEqual(usage(9))
    await source.at(4)
    expect(source.fetchUsage).toHaveBeenCalledTimes(1)
    await expect(source.at(5)).resolves.toEqual(usage(10))
  })

  it('does not call the endpoint without a valid token', async () => {
    const source = setup([], null)
    await expect(source.at(0)).resolves.toBeNull()
    expect(source.fetchUsage).not.toHaveBeenCalled()
  })

  it('identifies as the installed Claude Code, asking its version once', async () => {
    const source = setup([ok(9), ok(10)])
    await source.at(0)
    await source.at(5)
    expect(source.claudeVersion).toHaveBeenCalledTimes(1)
    expect(source.fetchUsage).toHaveBeenCalledWith('tok', { userAgent: 'claude-code/2.1.400' })
  })

  it('falls back to a known version when claude is not on PATH', async () => {
    const fetchUsage = vi.fn(async () => ok(9))
    const weekly = createWeeklySource({
      readToken: async () => 'tok',
      fetchUsage,
      claudeVersion: async () => {
        throw new Error('spawn claude ENOENT')
      },
      now: () => T0,
      log: vi.fn(),
    })
    await weekly()
    expect(fetchUsage).toHaveBeenCalledWith('tok', {
      userAgent: `claude-code/${FALLBACK_CLAUDE_CODE_VERSION}`,
    })
  })

  it('never logs the token', async () => {
    const log = vi.fn()
    const weekly = createWeeklySource({
      readToken: async () => 'sk-ant-oat01-secret',
      fetchUsage: async () => ({ kind: 'rate_limited' }),
      claudeVersion: async () => '2.1.400',
      now: () => T0,
      log,
    })
    await weekly()
    log.mock.calls.flat().forEach((message) => expect(String(message)).not.toContain('sk-ant'))
  })

  describe('with a store', () => {
    const memoryStore = (saved: WeeklyUsage | null) => {
      const state = { saved }
      return Object.assign(state, {
        load: vi.fn(async () => state.saved),
        save: vi.fn(async (usage: WeeklyUsage) => {
          state.saved = usage
        }),
      })
    }

    const source = (store: ReturnType<typeof memoryStore>, token: string | null, time = T0) =>
      createWeeklySource({
        readToken: async () => token,
        fetchUsage: async () => ok(12),
        claudeVersion: async () => '2.1.400',
        now: () => time,
        log: vi.fn(),
        store,
      })

    it('uses the saved usage after a restart with an expired token', async () => {
      const store = memoryStore(usage(9))
      await expect(source(store, null)()).resolves.toEqual(usage(9))
      expect(store.load).toHaveBeenCalledTimes(1)
    })

    it('drops a saved usage whose window has reset', async () => {
      const store = memoryStore(usage(9))
      await expect(source(store, null, T0 + 3 * 24 * 60 * MIN)()).resolves.toBeNull()
    })

    it('saves each official usage it fetches', async () => {
      const store = memoryStore(usage(9))
      const weekly = source(store, 'tok')
      await expect(weekly()).resolves.toEqual(usage(12))
      expect(store.save).toHaveBeenCalledWith(usage(12))
      await weekly()
      expect(store.load).toHaveBeenCalledTimes(1)
    })

    it('keeps working when the store fails', async () => {
      const store = memoryStore(null)
      store.load.mockRejectedValueOnce(new Error('EACCES'))
      store.save.mockRejectedValueOnce(new Error('ENOSPC'))
      await expect(source(store, 'tok')()).resolves.toEqual(usage(12))
    })
  })
})

describe('installedClaudeVersion', () => {
  it('reads the version from claude --version, with a timeout', async () => {
    const execFile = vi.fn(async () => ({ stdout: '2.1.400 (Claude Code)\n' }))
    await expect(installedClaudeVersion({ execFile })).resolves.toBe('2.1.400')
    expect(execFile).toHaveBeenCalledWith('claude', ['--version'], { timeout: 5_000 })
  })

  it('fails on empty output, so the source falls back', async () => {
    const execFile = vi.fn(async () => ({ stdout: '  ' }))
    await expect(installedClaudeVersion({ execFile })).rejects.toThrow('empty claude --version')
  })
})
