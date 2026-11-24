import type { MediaState } from '@stream-deck/shared'
import { act, renderHook } from '@testing-library/react-native'
import { progressAt, useProgress } from '../use-progress'

const media = (overrides: Partial<MediaState> = {}): MediaState => ({
  title: 'Ogum Ogum',
  artist: 'Criolo',
  album: null,
  appName: 'Google Chrome',
  durationSec: 230,
  elapsedSec: 10,
  elapsedAt: 1_000_000,
  playing: true,
  ...overrides,
})

describe('progressAt', () => {
  it('advances from the reported position while playing', () => {
    expect(progressAt(media(), 1_005_000)).toEqual({ elapsedSec: 15, durationSec: 230 })
  })

  it('stays put while paused', () => {
    expect(progressAt(media({ playing: false }), 1_060_000)?.elapsedSec).toBe(10)
  })

  it('clamps to the track end, never goes behind the report, and needs a duration', () => {
    expect(progressAt(media(), 2_000_000)?.elapsedSec).toBe(230)
    expect(progressAt(media(), 0)?.elapsedSec).toBe(10)
    expect(progressAt(media({ durationSec: null }), 1_005_000)).toBeNull()
  })
})

describe('useProgress', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(1_000_000)
  })
  afterEach(() => jest.useRealTimers())

  it('ticks every second while playing', async () => {
    const { result } = await renderHook(() => useProgress(media()))
    expect(result.current?.elapsedSec).toBe(10)
    await act(async () => jest.advanceTimersByTime(3000))
    expect(result.current?.elapsedSec).toBe(13)
  })

  it('does not tick while paused and returns null without media', async () => {
    const paused = media({ playing: false })
    const { result, rerender } = await renderHook(
      (props: { media: MediaState | null }) => useProgress(props.media),
      { initialProps: { media: paused } },
    )
    await act(async () => jest.advanceTimersByTime(5000))
    expect(result.current?.elapsedSec).toBe(10)
    await rerender({ media: null })
    expect(result.current).toBeNull()
  })
})
