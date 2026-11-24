import type { Metrics } from '@stream-deck/shared'

/** How far back the home charts look. */
export const HISTORY_WINDOW_MS = 60_000

/** Appends `sample` and drops samples older than `windowMs` before it (samples arrive in `ts` order). */
export const appendSample = (
  history: readonly Metrics[],
  sample: Metrics,
  windowMs: number = HISTORY_WINDOW_MS,
): Metrics[] => [...history.filter((entry) => entry.ts > sample.ts - windowMs), sample]
