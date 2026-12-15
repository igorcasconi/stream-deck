import type { WeeklyUsage } from './compute-usage'

// Fixed on purpose: the OAuth token must never go anywhere else
const USAGE_URL = 'https://api.anthropic.com/api/oauth/usage'
const OAUTH_BETA = 'oauth-2025-04-20'
const TIMEOUT_MS = 10_000

export type WeeklyUsageResult =
  { kind: 'ok'; usage: WeeklyUsage } | { kind: 'rate_limited' } | { kind: 'failed' }

type FetchLike = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<Response>

export type FetchUsageDeps = {
  /** `claude-code/<version>`: other clients reportedly hit a much stricter rate limit. */
  userAgent: string
  fetch?: FetchLike
  timeoutMs?: number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const timeOf = (value: unknown) => {
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isFinite(time) ? time : null
}

/** The endpoint is undocumented: read only the fields we need and tolerate the rest. */
export const parseWeeklyUsage = (body: unknown): WeeklyUsage | null => {
  if (!isRecord(body) || !isRecord(body.seven_day)) return null
  const { utilization, resets_at } = body.seven_day
  const resetsAt = timeOf(resets_at)
  if (typeof utilization !== 'number' || !Number.isFinite(utilization) || resetsAt === null)
    return null
  const breakdown = isRecord(body.seven_day_breakdown) ? body.seven_day_breakdown : {}
  return { utilization, resetsAt, windowStartedAt: timeOf(breakdown.window_started_at) }
}

/** Never throws, and never puts the token in a result or log: errors collapse to `failed`. */
export const fetchWeeklyUsage = async (
  token: string,
  { userAgent, fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS }: FetchUsageDeps,
): Promise<WeeklyUsageResult> => {
  try {
    const response = await fetch(USAGE_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        'anthropic-beta': OAUTH_BETA,
        'User-Agent': userAgent,
      },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (response.status === 429) return { kind: 'rate_limited' }
    if (!response.ok) return { kind: 'failed' }
    const usage = parseWeeklyUsage(await response.json())
    return usage ? { kind: 'ok', usage } : { kind: 'failed' }
  } catch {
    return { kind: 'failed' }
  }
}
