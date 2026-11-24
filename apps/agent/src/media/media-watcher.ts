import { execFile as execFileCb, spawn as spawnCb } from 'node:child_process'
import { createInterface } from 'node:readline'
import { promisify } from 'node:util'
import type { AgentMessage, Artwork, MediaCommand, MediaState } from '@stream-deck/shared'
import { shrinkArtwork } from './artwork'
import {
  applyStreamLine,
  artworkKey,
  artworkOf,
  bundleIdOf,
  parseStreamLine,
  toMediaState,
  type RawNowPlaying,
} from './stream-state'

export type MediaStateMessage = Extract<AgentMessage, { type: 'media.state' }>

export type ChildProcessLike = {
  stdout: NodeJS.ReadableStream | null
  on(event: 'close', listener: () => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  kill(signal?: NodeJS.Signals): boolean
}

export type MediaWatcherDeps = {
  /** `media-control` path, or null when it is not installed (the watcher stays inert). */
  bin: string | null
  /** Display name for the app playing, from its bundle id. */
  appName: (bundleId: string) => Promise<string>
  onChange: (message: MediaStateMessage) => void
  spawn?: (file: string, args: readonly string[]) => ChildProcessLike
  execFile?: (file: string, args: readonly string[]) => Promise<unknown>
  shrink?: (artwork: Artwork) => Promise<Artwork>
  log?: (message: string) => void
  retry?: { minMs: number; maxMs: number }
}

export type MediaWatcher = {
  /** Starts `media-control stream`; returns the stop function (fits `createClientGate`). */
  start: () => () => void
  /** Current state including artwork, for clients that join later. */
  snapshot: () => MediaStateMessage
  command: (command: MediaCommand) => Promise<void>
}

const COMMAND_ARGS: Record<MediaCommand, string> = {
  toggle: 'toggle-play-pause',
  next: 'next-track',
  previous: 'previous-track',
}

const sameMedia = (a: MediaState | null, b: MediaState | null) =>
  JSON.stringify(a) === JSON.stringify(b)

export const createMediaWatcher = ({
  bin,
  appName,
  onChange,
  spawn = (file, args) => spawnCb(file, args, { stdio: ['ignore', 'pipe', 'ignore'] }),
  execFile = promisify(execFileCb),
  shrink = shrinkArtwork,
  log = console.error,
  retry = { minMs: 1000, maxMs: 30_000 },
}: MediaWatcherDeps): MediaWatcher => {
  let raw: RawNowPlaying | null = null
  let media: MediaState | null = null
  let artwork: Artwork | null = null
  let sentArtworkKey = ''
  // Updates are applied one at a time: resolving the app name is async
  let queue = Promise.resolve()

  const publish = async (next: RawNowPlaying | null) => {
    const bundleId = next && bundleIdOf(next)
    const nextMedia =
      next && toMediaState(next, bundleId ? await appName(bundleId) : 'Desconhecido')
    const key = nextMedia ? artworkKey(next) : ''
    const artworkChanged = key !== sentArtworkKey
    if (!artworkChanged && sameMedia(media, nextMedia)) return

    media = nextMedia
    if (!artworkChanged) return onChange({ type: 'media.state', media })
    sentArtworkKey = key
    const found = next && nextMedia ? artworkOf(next) : null
    artwork = found && (await shrink(found).catch(() => null))
    onChange({ type: 'media.state', media, artwork })
  }

  const handleLine = (line: string) => {
    const parsed = parseStreamLine(line)
    if (!parsed) return
    raw = applyStreamLine(raw, parsed)
    const snapshot = raw
    queue = queue.then(() => publish(snapshot)).catch((error: Error) => log(error.message))
  }

  const start = () => {
    if (!bin) return () => undefined
    const binPath = bin
    let stopped = false
    let attempt = 0
    let child: ChildProcessLike | null = null
    let timer: NodeJS.Timeout | undefined

    const run = () => {
      const proc = spawn(binPath, ['stream'])
      child = proc
      if (proc.stdout) {
        createInterface({ input: proc.stdout }).on('line', (line) => {
          attempt = 0
          handleLine(line)
        })
      }
      proc.on('error', (error) => log(`media-control: ${error.message}`))
      proc.on('close', () => {
        if (stopped) return
        // Never a tight loop: a broken adapter backs off up to `maxMs`
        const delay = Math.min(retry.minMs * 2 ** attempt, retry.maxMs)
        attempt += 1
        log(`media-control stream exited; retrying in ${delay} ms`)
        timer = setTimeout(run, delay)
      })
    }

    run()
    return () => {
      stopped = true
      clearTimeout(timer)
      child?.kill('SIGTERM')
    }
  }

  const command = async (cmd: MediaCommand) => {
    if (!bin) throw new Error('media-control is not installed (brew install media-control)')
    await execFile(bin, [COMMAND_ARGS[cmd]])
  }

  return { start, snapshot: () => ({ type: 'media.state', media, artwork }), command }
}
