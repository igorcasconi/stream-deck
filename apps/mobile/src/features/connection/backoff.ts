export const BACKOFF_BASE_MS = 1000
export const BACKOFF_MAX_MS = 30_000
export const BACKOFF_JITTER = 0.2

const MAX_EXPONENT = 15

/**
 * Delay before retry number `attempt` (0-based): 1s, 2s, 4s… with ±20% jitter, never above 30s.
 * `random` must return [0, 1) like Math.random; 0.5 means no jitter.
 */
export const backoffDelay = (attempt: number, random: () => number = Math.random): number => {
  const base = Math.min(BACKOFF_BASE_MS * 2 ** Math.min(attempt, MAX_EXPONENT), BACKOFF_MAX_MS)
  const jitter = 1 + (random() * 2 - 1) * BACKOFF_JITTER
  return Math.min(Math.round(base * jitter), BACKOFF_MAX_MS)
}
