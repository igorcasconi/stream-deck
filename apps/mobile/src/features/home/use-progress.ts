import type { MediaState } from '@stream-deck/shared'
import { useEffect, useState } from 'react'

const TICK_MS = 1000

export interface Progress {
  elapsedSec: number
  durationSec: number
}

/**
 * Position at `now`, extrapolated from the agent's last reported position while playing
 * (the agent only pushes on changes, never every second). Null without a known duration.
 */
export const progressAt = (
  { elapsedSec, elapsedAt, durationSec, playing }: MediaState,
  now: number,
): Progress | null => {
  if (durationSec === null) return null
  // `now` may lag a fresh report by up to a tick: never move behind the reported position
  const elapsed = playing ? elapsedSec + Math.max(now - elapsedAt, 0) / 1000 : elapsedSec
  return { elapsedSec: Math.min(Math.max(elapsed, 0), durationSec), durationSec }
}

/** Re-renders once a second only while something plays. */
export function useProgress(media: MediaState | null): Progress | null {
  const [now, setNow] = useState(Date.now)
  const playing = media?.playing ?? false

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [playing])

  return media && progressAt(media, now)
}
