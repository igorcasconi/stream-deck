import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Artwork } from '@stream-deck/shared'
import {
  createMediaWatcher,
  type ChildProcessLike,
  type MediaStateMessage,
  type MediaWatcherDeps,
} from '../../src/media/media-watcher'

const line = (diff: boolean, payload: Record<string, unknown>) =>
  `${JSON.stringify({ type: 'data', diff, payload })}\n`

const TRACK = {
  title: 'Magnética',
  artist: 'BRAZA',
  album: 'Magnética',
  bundleIdentifier: 'com.google.Chrome',
  duration: 196,
  elapsedTime: 3,
  timestamp: '2026-11-24T17:46:30Z',
  playing: true,
  artworkData: '/9j/4AAQ',
  artworkMimeType: 'image/jpeg',
  contentItemIdentifier: 'A',
}

class FakeChild extends EventEmitter implements ChildProcessLike {
  stdout = new PassThrough()
  kill = vi.fn(() => {
    this.emit('close')
    return true
  })
  write(text: string) {
    this.stdout.write(text)
  }
}

const setup = (overrides: Partial<MediaWatcherDeps> = {}) => {
  const children: FakeChild[] = []
  const messages: MediaStateMessage[] = []
  const deps = {
    bin: '/opt/homebrew/bin/media-control',
    appName: vi.fn(async () => 'Google Chrome'),
    onChange: (message: MediaStateMessage) => messages.push(message),
    spawn: vi.fn(() => {
      const child = new FakeChild()
      children.push(child)
      return child
    }),
    execFile: vi.fn(async () => ({})),
    shrink: vi.fn(async (artwork: Artwork) => artwork),
    log: vi.fn(),
    ...overrides,
  }
  return { watcher: createMediaWatcher(deps), deps, children, messages }
}

// Lets readline and the publish queue drain
const settle = async () => {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setImmediate(resolve))
}

describe('createMediaWatcher', () => {
  afterEach(() => vi.useRealTimers())

  it('streams the now playing state with its artwork', async () => {
    const { watcher, deps, children, messages } = setup()
    watcher.start()
    expect(deps.spawn).toHaveBeenCalledWith('/opt/homebrew/bin/media-control', ['stream'])
    children[0]?.write(line(false, TRACK))
    await settle()
    expect(messages).toEqual([
      {
        type: 'media.state',
        media: {
          title: 'Magnética',
          artist: 'BRAZA',
          album: 'Magnética',
          appName: 'Google Chrome',
          durationSec: 196,
          elapsedSec: 3,
          elapsedAt: Date.parse('2026-11-24T17:46:30Z'),
          playing: true,
        },
        artwork: { mime: 'image/jpeg', data: '/9j/4AAQ' },
      },
    ])
    expect(deps.appName).toHaveBeenCalledWith('com.google.Chrome')
  })

  it('sends play/pause without artwork and skips diffs that change nothing shown', async () => {
    const { watcher, children, messages } = setup()
    watcher.start()
    children[0]?.write(line(false, TRACK))
    children[0]?.write(line(true, { playing: false }))
    children[0]?.write(line(true, { contentItemIdentifier: 'B' }))
    await settle()
    expect(messages).toHaveLength(2)
    expect(messages[1]).toEqual({
      type: 'media.state',
      media: expect.objectContaining({ playing: false }),
    })
    expect('artwork' in (messages[1] ?? {})).toBe(false)
    expect(watcher.snapshot().artwork).toEqual({ mime: 'image/jpeg', data: '/9j/4AAQ' })
  })

  it('sends the new artwork on a track change and clears everything when playback ends', async () => {
    const { watcher, children, messages } = setup()
    watcher.start()
    children[0]?.write(line(false, TRACK))
    children[0]?.write(line(false, { ...TRACK, title: 'Outra', artworkData: 'iVBOR' }))
    children[0]?.write(line(false, {}))
    await settle()
    expect(messages.map((m) => [m.media?.title ?? null, m.artwork?.data ?? m.artwork])).toEqual([
      ['Magnética', '/9j/4AAQ'],
      ['Outra', 'iVBOR'],
      [null, null],
    ])
  })

  it('shrinks artwork before sending it', async () => {
    const shrink = vi.fn(async () => ({ mime: 'image/jpeg', data: 'small' }))
    const { watcher, children, messages } = setup({ shrink })
    watcher.start()
    children[0]?.write(line(false, TRACK))
    await settle()
    expect(shrink).toHaveBeenCalledWith({ mime: 'image/jpeg', data: '/9j/4AAQ' })
    expect(messages[0]?.artwork).toEqual({ mime: 'image/jpeg', data: 'small' })
  })

  it('sends the track without artwork when shrinking fails', async () => {
    const shrink = vi.fn(async () => {
      throw new Error('sips failed')
    })
    const { watcher, children, messages } = setup({ shrink })
    watcher.start()
    children[0]?.write(line(false, TRACK))
    await settle()
    expect(messages).toEqual([
      {
        type: 'media.state',
        media: expect.objectContaining({ title: 'Magnética' }),
        artwork: null,
      },
    ])
    expect(watcher.snapshot().artwork).toBeNull()
  })

  it('restarts a dead stream with backoff and stops for good on stop', async () => {
    vi.useFakeTimers()
    const { watcher, deps, children } = setup({ retry: { minMs: 1000, maxMs: 2000 } })
    const stop = watcher.start()

    children[0]?.emit('close')
    await vi.advanceTimersByTimeAsync(999)
    expect(deps.spawn).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(deps.spawn).toHaveBeenCalledTimes(2)

    children[1]?.emit('close')
    await vi.advanceTimersByTimeAsync(2000)
    expect(deps.spawn).toHaveBeenCalledTimes(3)

    stop()
    expect(children[2]?.kill).toHaveBeenCalledWith('SIGTERM')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(deps.spawn).toHaveBeenCalledTimes(3)
  })

  it('maps commands to media-control subcommands', async () => {
    const execFile = vi.fn<(file: string, args: readonly string[]) => Promise<unknown>>(
      async () => ({}),
    )
    const { watcher } = setup({ execFile })
    await watcher.command('toggle')
    await watcher.command('next')
    await watcher.command('previous')
    expect(execFile.mock.calls).toEqual([
      ['/opt/homebrew/bin/media-control', ['toggle-play-pause']],
      ['/opt/homebrew/bin/media-control', ['next-track']],
      ['/opt/homebrew/bin/media-control', ['previous-track']],
    ])
  })

  it('ignores garbage lines', async () => {
    const { watcher, children, messages } = setup()
    watcher.start()
    children[0]?.write('not json\n')
    await settle()
    expect(messages).toEqual([])
  })
})
