import { describe, expect, it } from 'vitest'
import {
  applyStreamLine,
  artworkKey,
  artworkOf,
  bundleIdOf,
  parseStreamLine,
  toMediaState,
  type RawNowPlaying,
} from '../../src/media/stream-state'

// Captured from `media-control stream` (0.9.0, macOS 26.5) with YouTube in Chrome, then
// paused and resumed; artwork shortened
const FULL =
  '{"type":"data","diff":false,"payload":{"playbackRate":1,"album":"Magnética","elapsedTime":3.179562,"timestamp":"2026-11-24T17:46:30Z","bundleIdentifier":"com.google.Chrome","processIdentifier":640,"artworkData":"/9j/4AAQ","title":"Magnética","artworkMimeType":"image/jpeg","duration":196.056258,"artist":"BRAZA","contentItemIdentifier":"73185B0C","playing":true}}'
const SPIKE = [
  FULL,
  '{"type":"data","diff":true,"payload":{"playing":false}}',
  '{"type":"data","diff":true,"payload":{"playbackRate":0,"elapsedTime":12.239599,"timestamp":"2026-11-24T17:46:39Z","contentItemIdentifier":"502305F7"}}',
  '{"type":"data","diff":true,"payload":{"playing":true}}',
]

const states = (lines: string[]) =>
  lines.reduce<(RawNowPlaying | null)[]>((acc, line) => {
    const parsed = parseStreamLine(line)
    const previous = acc.at(-1) ?? null
    return [...acc, parsed ? applyStreamLine(previous, parsed) : previous]
  }, [])

const replay = (lines: string[]) => states(lines).at(-1) ?? null

describe('parseStreamLine', () => {
  it('ignores invalid JSON and non-data lines', () => {
    expect(parseStreamLine('{oops')).toBeNull()
    expect(parseStreamLine('{"type":"error","message":"x"}')).toBeNull()
    expect(parseStreamLine('[1]')).toBeNull()
  })

  it('treats a missing payload as empty', () => {
    expect(parseStreamLine('{"type":"data","diff":false}')).toEqual({ diff: false, payload: {} })
  })
})

describe('applyStreamLine + toMediaState (spike sequence)', () => {
  const [playing, paused, positioned, resumed] = states(SPIKE).map((raw) =>
    raw ? toMediaState(raw, 'Google Chrome') : null,
  )

  it('maps the full payload', () => {
    expect(playing).toEqual({
      title: 'Magnética',
      artist: 'BRAZA',
      album: 'Magnética',
      appName: 'Google Chrome',
      durationSec: 196.056258,
      elapsedSec: 3.179562,
      elapsedAt: Date.parse('2026-11-24T17:46:30Z'),
      playing: true,
    })
  })

  it('merges diffs: pause, new position, resume', () => {
    expect(paused).toMatchObject({ playing: false, elapsedSec: 3.179562 })
    expect(positioned).toMatchObject({
      playing: false,
      elapsedSec: 12.239599,
      elapsedAt: Date.parse('2026-11-24T17:46:39Z'),
    })
    expect(resumed).toMatchObject({ playing: true, title: 'Magnética', elapsedSec: 12.239599 })
  })

  it('removes keys a diff sets to null', () => {
    const raw = replay([FULL, '{"type":"data","diff":true,"payload":{"artist":null}}'])
    expect(raw && toMediaState(raw, 'Chrome')?.artist).toBeNull()
  })

  it('a full empty payload means nothing is playing', () => {
    expect(replay([FULL, '{"type":"data","diff":false,"payload":{}}'])).toBeNull()
  })

  it('needs a title and tolerates a non-finite duration and missing timestamp', () => {
    expect(toMediaState({ artist: 'x' }, 'App')).toBeNull()
    expect(toMediaState({ title: 'Live', duration: null, playing: true }, 'App', 42)).toMatchObject(
      {
        durationSec: null,
        elapsedSec: 0,
        elapsedAt: 42,
      },
    )
  })
})

describe('artwork', () => {
  const [first, paused] = states(SPIKE)

  it('extracts the artwork and the bundle id', () => {
    expect(first && artworkOf(first)).toEqual({ mime: 'image/jpeg', data: '/9j/4AAQ' })
    expect(first && bundleIdOf(first)).toBe('com.google.Chrome')
    expect(artworkOf({ title: 'x' })).toBeNull()
  })

  it('keeps the same key across play/pause and changes it on a new track or late artwork', () => {
    expect(artworkKey(paused ?? null)).toBe(artworkKey(first ?? null))
    expect(artworkKey({ ...first, title: 'Other' })).not.toBe(artworkKey(first ?? null))
    expect(artworkKey({ ...first, artworkData: '/9j/4AAQSkZJ' })).not.toBe(
      artworkKey(first ?? null),
    )
    expect(artworkKey(null)).toBe('')
  })
})
