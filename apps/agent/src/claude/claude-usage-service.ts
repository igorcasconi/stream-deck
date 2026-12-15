import { CLAUDE_USAGE_INTERVAL_MS, type AgentMessage, type ClaudeUsage } from '@stream-deck/shared'
import { computeUsage, weekStartOf, type WeeklyUsage } from './compute-usage'
import { createJsonlLedger, type JsonlLedger } from './jsonl-ledger'

export type ClaudeUsageMessage = Extract<AgentMessage, { type: 'claude.usage' }>

export type ClaudeUsageServiceDeps = {
  onChange: (message: ClaudeUsageMessage) => void
  ledger?: JsonlLedger
  /** Official weekly usage; null when unavailable. */
  weekly?: () => Promise<WeeklyUsage | null>
  now?: () => number
  log?: (message: string) => void
}

export type ClaudeUsageService = {
  /** Reads now and every 5 min; returns the stop function (fits `createClientGate`). */
  start: () => () => void
  /** Latest usage, for clients that join later; null before the first read. */
  snapshot: () => ClaudeUsageMessage | null
}

const localMidnight = (now: number) => new Date(now).setHours(0, 0, 0, 0)

const sameUsage = (a: ClaudeUsage | null | undefined, b: ClaudeUsage | null) =>
  JSON.stringify(a) === JSON.stringify(b)

export const createClaudeUsageService = ({
  onChange,
  ledger = createJsonlLedger(),
  weekly = async () => null,
  now = Date.now,
  log = console.error,
}: ClaudeUsageServiceDeps): ClaudeUsageService => {
  // Kept across stop/start: a reconnecting client must not trigger a full re-read.
  // Undefined until the first read: replaying a null then would hide the card a client of a
  // restarted agent still shows dimmed
  let usage: ClaudeUsage | null | undefined

  const read = async () => {
    const time = now()
    const official = await weekly()
    const weekStart = weekStartOf(official, time)
    const dayStart = localMidnight(time)
    const hasJsonl = await ledger.refresh(weekStart)
    ledger.prune(Math.min(weekStart, dayStart))
    return computeUsage({
      entries: ledger.entries(),
      weekly: official,
      hasJsonl,
      now: time,
      dayStart,
    })
  }

  const start = () => {
    let stopped = false
    let timer: NodeJS.Timeout | undefined

    // Chained setTimeout, as in metrics: a slow read never overlaps the next one
    const tick = async () => {
      const next = await read().catch((error: Error) => {
        log(`claude usage: ${error.message}`)
        return undefined
      })
      if (stopped) return
      if (next !== undefined && !sameUsage(usage, next)) {
        usage = next
        onChange({ type: 'claude.usage', usage })
      }
      timer = setTimeout(() => void tick(), CLAUDE_USAGE_INTERVAL_MS)
    }

    void tick()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }

  return {
    start,
    snapshot: () => (usage === undefined ? null : { type: 'claude.usage', usage }),
  }
}
