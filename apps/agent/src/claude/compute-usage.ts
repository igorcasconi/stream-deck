import type { ClaudeUsage } from '@stream-deck/shared'
import type { UsageEntry } from './jsonl-ledger'

const WEEK_MS = 7 * 24 * 3_600_000

/** Official weekly limit usage, from the OAuth usage endpoint. */
export type WeeklyUsage = {
  /** 0–100, may go above 100. */
  utilization: number
  resetsAt: number
  windowStartedAt: number | null
}

export type UsageInput = {
  entries: readonly UsageEntry[]
  weekly: WeeklyUsage | null
  /** Whether any Claude Code transcript exists; without them tokens are unknown, not zero. */
  hasJsonl: boolean
  now: number
  /** Local midnight of `now`. */
  dayStart: number
}

export const weekStartOf = (weekly: WeeklyUsage | null, now: number) => {
  if (!weekly) return now - WEEK_MS
  return weekly.windowStartedAt ?? weekly.resetsAt - WEEK_MS
}

const tokensSince = (entries: readonly UsageEntry[], start: number, now: number) =>
  entries
    .filter((entry) => entry.ts >= start && entry.ts <= now)
    .reduce((sum, entry) => sum + entry.input + entry.output + entry.cacheCreation, 0)

// Today's share of the weekly limit, assuming every token weighs the same
const dayShare = (weekPercent: number | null, dayTokens: number, weekTokens: number) => {
  if (weekPercent === null) return null
  if (weekTokens === 0) return 0
  return (weekPercent * dayTokens) / weekTokens
}

/** Usage to show, or null to hide the card (no source at all, or nothing used this week). */
export const computeUsage = ({
  entries,
  weekly,
  hasJsonl,
  now,
  dayStart,
}: UsageInput): ClaudeUsage | null => {
  if (!hasJsonl && !weekly) return null
  const weekStart = weekStartOf(weekly, now)
  const weekTokens = tokensSince(entries, weekStart, now)
  const dayTokens = tokensSince(entries, dayStart, now)
  const weekPercent = weekly?.utilization ?? null
  if (weekTokens === 0 && !weekPercent) return null

  // On the day the week resets, tokens before the reset belong to the previous week's limit
  const dayInWeekTokens = weekStart > dayStart ? weekTokens : dayTokens
  const dayPercent = dayShare(weekPercent, dayInWeekTokens, weekTokens)
  return {
    today: { tokens: hasJsonl ? dayTokens : null, percent: dayPercent },
    week: { tokens: hasJsonl ? weekTokens : null, percent: weekPercent },
  }
}
