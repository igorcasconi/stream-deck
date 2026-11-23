import { mkdtemp, rm } from 'node:fs/promises'
import { createServer as createNetServer, type Server as NetServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadOrCreateIdentity } from '../../src/identity'
import { EXIT_PORT_IN_USE, runStart, type StartDeps } from '../../src/commands/start'
import type { MetricsSource } from '../../src/metrics'
import { connect, type TestClient } from '../server/client'

const HOST = '127.0.0.1'

const fakeSource: MetricsSource = {
  currentLoad: async () => ({ currentLoad: 12.5 }),
  mem: async () => ({ active: 4_000, total: 16_000 }),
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
})
