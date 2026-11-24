/** `m:ss` (or `h:mm:ss`) for a track position in seconds. */
export const formatTrackTime = (seconds: number) => {
  const total = Math.max(Math.floor(seconds), 0)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}
