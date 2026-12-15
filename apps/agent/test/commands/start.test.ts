import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer as createNetServer, type Server as NetServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AgentMessage } from '@stream-deck/shared'
import type { VolumeApi, VolumeReading } from '../../src/audio/volume-api'
import { loadOrCreateIdentity } from '../../src/identity'
import { EXIT_PORT_IN_USE, runStart, type StartDeps } from '../../src/commands/start'
import type { MetricsSource } from '../../src/metrics'
import { connect, type TestClient } from '../server/client'

const HOST = '127.0.0.1'

const fakeSource: MetricsSource = {
  currentLoad: async () => ({ currentLoad: 12.5 }),
  mem: async () => ({ active: 4_000, total: 16_000 }),
}

// In-memory Mac volume: setters change what the next read returns
const fakeVolume = (): VolumeApi => {
  let reading: VolumeReading = { outputMuted: false, inputVolume: 40 }
  return {
    read: async () => reading,
    setOutputMuted: async (outputMuted) => {
      reading = { ...reading, outputMuted }
    },
    setInputVolume: async (inputVolume) => {
      reading = { ...reading, inputVolume }
    },
  }
}

// Skips interleaved pushes (metrics, audio) until a message of `type` arrives
const nextOfType = async <T extends AgentMessage['type']>(client: TestClient, type: T) => {
  for (;;) {
    const message = await client.next()
    if (message.type === type) return message as Extract<AgentMessage, { type: T }>
  }
}

const deferred = () => {
  let resolve = () => {}
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const occupyPort = async (): Promise<NetServer> => {
  const server = createNetServer()
  await new Promise<void>((resolve) => server.listen(0, resolve))
  return server
}

describe('runStart', () => {
  let dir: string
  const clients: TestClient[] = []
  const blockers: NetServer[] = []

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'start-test-'))
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.socket.terminate())
    await Promise.all(
      blockers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    )
    await rm(dir, { recursive: true, force: true })
  })

  const launch = (overrides: Partial<StartDeps> = {}) => {
    const logs: string[] = []
    const errors: string[] = []
    const shutdown = deferred()
    const exit = runStart(
      { name: 'start', port: 0, host: HOST },
      {
        configDir: dir,
        metricsSource: fakeSource,
        log: (message) => logs.push(message),
        logError: (message) => errors.push(message),
        waitForShutdown: () => shutdown.promise,
        // No real osascript in tests; audio tests pass a fake volume
        controls: { volume: null, mediaBin: null, claudeProjects: null },
        ...overrides,
      },
    )
    const port = async (): Promise<number> => {
      const line = await vi.waitFor(() => {
        const match = logs.join('\n').match(/listening on 127\.0\.0\.1:(\d+)/)
        if (!match?.[1]) throw new Error('agent not listening yet')
        return match[1]
      })
      return Number(line)
    }
    return { logs, errors, exit, port, stop: shutdown.resolve }
  }

  it('prints QR and host:port, then exits 0 on shutdown', async () => {
    const agent = launch()
    const port = await agent.port()
    const output = agent.logs.join('\n')
    expect(output).toContain(`${HOST}:${port}`)
    expect(output).toMatch(/[▀▄█]/)
    agent.stop()
    await expect(agent.exit).resolves.toBe(0)
  })

  it('streams metrics to an authenticated client within 2.5s', async () => {
    const agent = launch()
    const client = await connect(await agent.port())
    clients.push(client)
    const { token } = await loadOrCreateIdentity({ dir })
    client.auth(token)
    expect((await client.next()).type).toBe('auth.ok')
    const startedAt = Date.now()
    const message = await client.next()
    expect(Date.now() - startedAt).toBeLessThanOrEqual(2_500)
    expect(message).toMatchObject({
      type: 'metrics',
      data: { cpu: 12.5, memUsed: 4_000, memTotal: 16_000 },
    })
    agent.stop()
    await expect(agent.exit).resolves.toBe(0)
    await expect(client.closed).resolves.toBeTypeOf('number')
  })

  it('does not sample metrics without an authenticated client', async () => {
    const currentLoad = vi.fn(fakeSource.currentLoad)
    const agent = launch({ metricsSource: { ...fakeSource, currentLoad } })
    const client = await connect(await agent.port())
    clients.push(client)
    expect(currentLoad).not.toHaveBeenCalled()
    agent.stop()
    await expect(agent.exit).resolves.toBe(0)
  })

  it('exits 2 with a --port hint when the port is in use', async () => {
    const blocker = await occupyPort()
    blockers.push(blocker)
    const { port } = blocker.address() as AddressInfo
    const errors: string[] = []
    const exit = await runStart(
      { name: 'start', port, host: HOST },
      { configDir: dir, metricsSource: fakeSource, logError: (message) => errors.push(message) },
    )
    expect(exit).toBe(EXIT_PORT_IN_USE)
    expect(errors.join('\n')).toMatch(new RegExp(`${port}.*--port`))
  })

  it('exits 1 with a clear error on an unsupported platform', async () => {
    const agent = launch({ platform: 'linux' })
    await expect(agent.exit).resolves.toBe(1)
    expect(agent.errors.join('\n')).toContain('Unsupported platform: linux')
  })

  describe('audio', () => {
    const authed = async (port: number) => {
      const client = await connect(port)
      clients.push(client)
      const { token } = await loadOrCreateIdentity({ dir })
      client.auth(token)
      expect((await client.next()).type).toBe('auth.ok')
      return client
    }

    it('pushes the audio state to a client right after it authenticates', async () => {
      const agent = launch({
        controls: { volume: fakeVolume(), mediaBin: null, claudeProjects: null },
      })
      const client = await authed(await agent.port())
      expect(await nextOfType(client, 'audio.state')).toEqual({
        type: 'audio.state',
        state: { outputMuted: false, inputMuted: false },
      })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })

    it('replays the current state to a client that joins later', async () => {
      const agent = launch({
        controls: { volume: fakeVolume(), mediaBin: null, claudeProjects: null },
      })
      const port = await agent.port()
      await nextOfType(await authed(port), 'audio.state')
      const late = await authed(port)
      expect((await nextOfType(late, 'audio.state')).state.outputMuted).toBe(false)
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })

    it('answers audio.mute with the new state and broadcasts it', async () => {
      const agent = launch({
        controls: { volume: fakeVolume(), mediaBin: null, claudeProjects: null },
      })
      const client = await authed(await agent.port())
      await nextOfType(client, 'audio.state')
      client.send({ type: 'audio.mute', reqId: 'r1', target: 'input', muted: true })
      expect(await nextOfType(client, 'audio.mute.result')).toEqual({
        type: 'audio.mute.result',
        reqId: 'r1',
        state: { outputMuted: false, inputMuted: true },
      })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })

    it('answers error to audio.mute where volume control is unavailable', async () => {
      const agent = launch()
      const client = await authed(await agent.port())
      client.send({ type: 'audio.mute', reqId: 'r1', target: 'output', muted: true })
      expect(await nextOfType(client, 'error')).toMatchObject({ reqId: 'r1' })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })
  })

  describe('media', () => {
    const authed = async (port: number) => {
      const client = await connect(port)
      clients.push(client)
      const { token } = await loadOrCreateIdentity({ dir })
      client.auth(token)
      expect((await client.next()).type).toBe('auth.ok')
      return client
    }

    // Stand-in for Homebrew's media-control: `stream` prints one now playing line, then idles
    const fakeMediaControl = async () => {
      const bin = path.join(dir, 'media-control')
      const payload = JSON.stringify({
        type: 'data',
        diff: false,
        payload: {
          title: 'Magnética',
          artist: 'BRAZA',
          bundleIdentifier: 'com.google.Chrome',
          elapsedTime: 3,
          timestamp: '2026-11-24T17:46:30Z',
          playing: true,
          artworkData: '/9j/4AAQ',
          artworkMimeType: 'image/jpeg',
        },
      })
      await writeFile(
        bin,
        `#!/bin/sh\nif [ "$1" = stream ]; then echo '${payload}'; exec sleep 30; fi\nexit 0\n`,
      )
      await chmod(bin, 0o755)
      return bin
    }

    const apps = {
      listApps: async () => [{ id: 'com.google.Chrome', name: 'Google Chrome' }],
      launch: async () => ({ ok: true as const }),
      icon: async () => null,
    }

    it('pushes now playing with the app name and artwork, and runs commands', async () => {
      const agent = launch({
        apps,
        controls: { volume: null, mediaBin: await fakeMediaControl(), claudeProjects: null },
      })
      const client = await authed(await agent.port())

      const state = await vi.waitFor(
        async () => {
          const message = await nextOfType(client, 'media.state')
          if (!message.media) throw new Error('nothing playing yet')
          return message
        },
        { timeout: 5000 },
      )
      expect(state).toMatchObject({
        media: { title: 'Magnética', artist: 'BRAZA', appName: 'Google Chrome', playing: true },
        artwork: { mime: 'image/jpeg', data: '/9j/4AAQ' },
      })

      client.send({ type: 'media.command', reqId: 'r1', command: 'next' })
      expect(await nextOfType(client, 'media.command.result')).toEqual({
        type: 'media.command.result',
        reqId: 'r1',
        ok: true,
      })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })

    it('answers error to media.command without media-control', async () => {
      const agent = launch()
      const client = await authed(await agent.port())
      client.send({ type: 'media.command', reqId: 'r1', command: 'toggle' })
      expect(await nextOfType(client, 'error')).toMatchObject({ reqId: 'r1' })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })
  })

  describe('claude usage', () => {
    const authed = async (port: number) => {
      const client = await connect(port)
      clients.push(client)
      const { token } = await loadOrCreateIdentity({ dir })
      client.auth(token)
      expect((await client.next()).type).toBe('auth.ok')
      return client
    }

    // One Claude Code transcript line from a minute ago
    const fakeProjects = async () => {
      const projects = path.join(dir, 'claude-projects')
      await mkdir(path.join(projects, '-Users-me-app'), { recursive: true })
      const line = JSON.stringify({
        type: 'assistant',
        requestId: 'req_1',
        timestamp: new Date(Date.now() - 60_000).toISOString(),
        message: {
          id: 'msg_1',
          usage: {
            input_tokens: 2,
            output_tokens: 333,
            cache_creation_input_tokens: 31_100,
            cache_read_input_tokens: 41_521,
          },
        },
      })
      await writeFile(path.join(projects, '-Users-me-app', 'session.jsonl'), `${line}\n`)
      return projects
    }

    it('pushes the token usage to a client right after it authenticates', async () => {
      const claudeProjects = await fakeProjects()
      const agent = launch({
        controls: { volume: null, mediaBin: null, claudeProjects },
        // Never the real Keychain / endpoint in tests
        claudeWeekly: async () => ({
          utilization: 9,
          resetsAt: Date.now() + 86_400_000,
          windowStartedAt: null,
        }),
      })
      const client = await authed(await agent.port())
      // The replay may carry `null` before the first read completes
      let message = await nextOfType(client, 'claude.usage')
      while (!message.usage) message = await nextOfType(client, 'claude.usage')
      expect(message.usage).toEqual({
        today: { tokens: 31_435, percent: 9 },
        week: { tokens: 31_435, percent: 9 },
      })
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })

    it('sends no usage where it is not supported', async () => {
      const agent = launch()
      const client = await authed(await agent.port())
      const types: string[] = []
      for (;;) {
        const message = await client.next()
        if (message.type === 'metrics') break
        types.push(message.type)
      }
      expect(types).not.toContain('claude.usage')
      agent.stop()
      await expect(agent.exit).resolves.toBe(0)
    })
  })
})
