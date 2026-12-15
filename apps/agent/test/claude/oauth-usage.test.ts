import { describe, expect, it, vi } from 'vitest'
import { fetchWeeklyUsage, parseWeeklyUsage } from '../../src/claude/oauth-usage'

const TOKEN = 'sk-ant-oat01-fake-token-for-tests'
const USER_AGENT = 'claude-code/2.1.333'

// Shape seen in the spike (2026-12-15): many codename fields, mostly null
const body = {
  five_hour: { utilization: 3, utilization_precise: 3.2, resets_at: '2026-12-15T23:00:00.5+00:00' },
  seven_day: {
    utilization: 9.0,
    utilization_precise: 9.04,
    resets_at: '2026-12-20T21:00:01.001094+00:00',
    limit_dollars: null,
    locked_reason: null,
  },
  seven_day_opus: null,
  tangelo: null,
  extra_usage: { is_enabled: false, currency: 'USD' },
  seven_day_breakdown: {
    as_of: '2026-12-15T20:00:00Z',
    window_started_at: '2026-12-13T21:00:01.001094+00:00',
    rows: [],
  },
}

const response = (status: number, json: unknown = body) =>
  new Response(JSON.stringify(json), { status, headers: { 'content-type': 'application/json' } })

describe('parseWeeklyUsage', () => {
  it('reads the weekly utilization, reset and window start, ignoring the rest', () => {
    expect(parseWeeklyUsage(body)).toEqual({
      utilization: 9,
      resetsAt: Date.parse('2026-12-20T21:00:01.001Z'),
      windowStartedAt: Date.parse('2026-12-13T21:00:01.001Z'),
    })
  })

  it('leaves the window start out when the breakdown is missing', () => {
    expect(parseWeeklyUsage({ ...body, seven_day_breakdown: null })?.windowStartedAt).toBeNull()
  })

  it('rejects a body without a usable weekly entry', () => {
    expect(parseWeeklyUsage(null)).toBeNull()
    expect(parseWeeklyUsage({ seven_day: null })).toBeNull()
    expect(parseWeeklyUsage({ seven_day: { utilization: '9', resets_at: 'x' } })).toBeNull()
    expect(parseWeeklyUsage({ seven_day: { utilization: 9, resets_at: 'not a date' } })).toBeNull()
  })
})

describe('fetchWeeklyUsage', () => {
  it('calls the usage endpoint with the OAuth headers', async () => {
    const fetch = vi.fn(async () => response(200))
    const result = await fetchWeeklyUsage(TOKEN, { fetch, userAgent: USER_AGENT })
    expect(result).toEqual({ kind: 'ok', usage: parseWeeklyUsage(body) })
    expect(fetch).toHaveBeenCalledWith('https://api.anthropic.com/api/oauth/usage', {
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'anthropic-beta': 'oauth-2025-04-20',
        'User-Agent': USER_AGENT,
      },
      signal: expect.any(AbortSignal),
    })
  })

  it('reports rate limiting apart from other failures', async () => {
    const limited = vi.fn(async () => response(429, { error: { type: 'rate_limit_error' } }))
    await expect(
      fetchWeeklyUsage(TOKEN, { fetch: limited, userAgent: USER_AGENT }),
    ).resolves.toEqual({ kind: 'rate_limited' })
  })

  it.each([401, 500])('fails on HTTP %i', async (status) => {
    const fetch = vi.fn(async () => response(status, {}))
    await expect(fetchWeeklyUsage(TOKEN, { fetch, userAgent: USER_AGENT })).resolves.toEqual({
      kind: 'failed',
    })
  })

  it('fails on an unexpected body, a body that is not JSON, or a network error', async () => {
    const unexpected = vi.fn(async () => response(200, { seven_day: null }))
    const notJson = vi.fn(async () => new Response('<html>', { status: 200 }))
    const offline = vi.fn(async () => {
      throw new TypeError('fetch failed')
    })
    for (const fetch of [unexpected, notJson, offline]) {
      await expect(fetchWeeklyUsage(TOKEN, { fetch, userAgent: USER_AGENT })).resolves.toEqual({
        kind: 'failed',
      })
    }
  })

  it('fails when the endpoint does not answer in time', async () => {
    // Hangs until aborted, like a server that never answers
    const fetch = vi.fn(
      (_url: string, init: { signal: AbortSignal }) =>
        new Promise<Response>((_, reject) =>
          init.signal.addEventListener('abort', () => reject(init.signal.reason)),
        ),
    )
    await expect(
      fetchWeeklyUsage(TOKEN, { fetch, userAgent: USER_AGENT, timeoutMs: 20 }),
    ).resolves.toEqual({ kind: 'failed' })
  })
})
