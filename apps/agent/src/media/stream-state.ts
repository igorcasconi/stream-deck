import type { Artwork, MediaState } from '@stream-deck/shared'

/** Merged `media-control` payload (adapter keys such as `title`, `elapsedTime`, `artworkData`). */
export type RawNowPlaying = Readonly<Record<string, unknown>>

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const text = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null)

const finite = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/** Parses one `media-control stream` line; anything that is not a data line is ignored (null). */
export const parseStreamLine = (line: string) => {
  try {
    const parsed: unknown = JSON.parse(line)
    if (!isRecord(parsed) || parsed.type !== 'data') return null
    return { diff: parsed.diff === true, payload: isRecord(parsed.payload) ? parsed.payload : {} }
  } catch {
    return null
  }
}

export type StreamLine = NonNullable<ReturnType<typeof parseStreamLine>>

/**
 * `diff: false` replaces the state; `diff: true` merges into it, a `null` value removing the key.
 * An empty state means nothing is playing.
 */
export const applyStreamLine = (
  current: RawNowPlaying | null,
  { diff, payload }: StreamLine,
): RawNowPlaying | null => {
  const merged = Object.entries({ ...(diff ? current : {}), ...payload }).filter(
    ([, value]) => value !== null,
  )
  return merged.length > 0 ? Object.fromEntries(merged) : null
}

export const bundleIdOf = (raw: RawNowPlaying) => text(raw.bundleIdentifier)

export const toMediaState = (
  raw: RawNowPlaying,
  appName: string,
  now: number = Date.now(),
): MediaState | null => {
  const title = text(raw.title)
  if (!title) return null
  const elapsedAt = Date.parse(text(raw.timestamp) ?? '')
  const duration = finite(raw.duration)
  return {
    title,
    artist: text(raw.artist),
    album: text(raw.album),
    appName,
    // The adapter may report an infinite or missing duration (live streams)
    durationSec: duration !== null && duration > 0 ? duration : null,
    elapsedSec: Math.max(finite(raw.elapsedTime) ?? 0, 0),
    elapsedAt: Number.isFinite(elapsedAt) ? elapsedAt : now,
    playing: raw.playing === true,
  }
}

export const artworkOf = (raw: RawNowPlaying): Artwork | null => {
  const data = text(raw.artworkData)
  const mime = text(raw.artworkMimeType)
  return data && mime ? { mime, data } : null
}

/**
 * Identifies the current artwork. `contentItemIdentifier` changes on play/pause, so the track
 * is keyed by its metadata; the data length catches artwork that arrives after the track.
 */
export const artworkKey = (raw: RawNowPlaying | null) =>
  raw ? [raw.title, raw.artist, raw.album, text(raw.artworkData)?.length ?? 0].join('|') : ''
