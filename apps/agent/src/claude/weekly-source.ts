import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'
import { CLAUDE_USAGE_INTERVAL_MS } from '@stream-deck/shared'
import type { WeeklyUsage } from './compute-usage'
import { readClaudeToken, SUBPROCESS_TIMEOUT_MS, type ExecFile } from './keychain-credential'
import { fetchWeeklyUsage, type FetchUsageDeps, type WeeklyUsageResult } from './oauth-usage'
import type { WeeklyStore } from './weekly-store'

/** Claude Code version seen in the spike; used when `claude` is not on PATH (LaunchAgent). */
export const FALLBACK_CLAUDE_CODE_VERSION = '2.1.333'
const MAX_BACKOFF_MS = 30 * 60_000

export const installedClaudeVersion = async ({
  execFile = promisify(execFileCb),
}: { execFile?: ExecFile } = {}) => {
  const { stdout } = await execFile('claude', ['--version'], { timeout: SUBPROCESS_TIMEOUT_MS })
  // "2.1.333 (Claude Code)"
  const version = stdout.trim().split(/\s+/)[0]
  if (!version) throw new Error('empty claude --version')
  return version
}

export type WeeklySourceDeps = {
  readToken?: () => Promise<string | null>
  fetchUsage?: (token: string, deps: FetchUsageDeps) => Promise<WeeklyUsageResult>
  claudeVersion?: () => Promise<string>
  now?: () => number
  log?: (message: string) => void
  /** Survives restarts; without it the last value lives in memory only. */
  store?: WeeklyStore
}

const MEMORY_ONLY: WeeklyStore = { load: async () => null, save: async () => {} }

/**
 * Official weekly usage for the usage service. Keeps the last good value until its window
 * resets (the token expires about an hour after Claude Code was last used), and backs off
 * exponentially while the endpoint rate limits.
 */
export const createWeeklySource = ({
  readToken = () => readClaudeToken(),
  fetchUsage = fetchWeeklyUsage,
  claudeVersion = () => installedClaudeVersion(),
  now = Date.now,
  log = console.error,
  store = MEMORY_ONLY,
}: WeeklySourceDeps = {}): (() => Promise<WeeklyUsage | null>) => {
  let last: WeeklyUsage | null = null
  let loaded: Promise<void> | null = null
  let nextFetchAt = 0
  let rateLimits = 0
  let userAgent: Promise<string> | null = null

  const agentName = () => {
    userAgent ??= claudeVersion()
      .catch(() => FALLBACK_CLAUDE_CODE_VERSION)
      .then((version) => `claude-code/${version}`)
    return userAgent
  }

  const fetchLatest = async (time: number) => {
    const token = await readToken()
    if (!token) return
    const result = await fetchUsage(token, { userAgent: await agentName() })
    if (result.kind === 'ok') {
      last = result.usage
      rateLimits = 0
      // Each client reconnect starts a read: keep the endpoint at one call per interval
      nextFetchAt = time + CLAUDE_USAGE_INTERVAL_MS
      await store.save(last).catch((error: Error) => log(`claude usage: ${error.message}`))
      return
    }
    if (result.kind !== 'rate_limited') return
    const delay = Math.min(CLAUDE_USAGE_INTERVAL_MS * 2 ** rateLimits, MAX_BACKOFF_MS)
    rateLimits += 1
    nextFetchAt = time + delay
    log(`claude usage: rate limited, next try in ${delay / 60_000} min`)
  }

  // A restart with an expired token still shows the last value, until its window resets
  const restore = () =>
    (loaded ??= store.load().then(
      (saved) => {
        last ??= saved
      },
      () => {},
    ))

  return async () => {
    await restore()
    const time = now()
    if (time >= nextFetchAt) await fetchLatest(time)
    if (last && time >= last.resetsAt) last = null
    return last
  }
}
