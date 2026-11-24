import { afterEach, describe, expect, it, vi } from 'vitest'
import { agentMessageSchema } from '@stream-deck/shared'
import type { Identity } from '../../src/identity'
import { tokenMatches } from '../../src/server/auth'
import { createRouter } from '../../src/server/router'
import {
  CLOSE_AUTH_TIMEOUT,
  CLOSE_UNAUTHORIZED,
  MAX_CLIENT_MESSAGE_BYTES,
  PortInUseError,
  createServer,
  type Server,
  type ServerOptions,
} from '../../src/server/ws-server'
import { connect, type TestClient } from './client'

const identity: Identity = { agentId: 'agent-1', token: 'secret-token-value', port: 0 }
const agent = { hostname: 'test-host', os: 'macos', agentVersion: '0.1.0' } as const

describe('createServer', () => {
  const servers: Server[] = []
  const clients: TestClient[] = []

  const start = async (options: Partial<ServerOptions> = {}) => {
    const server = await createServer({ port: 0, host: '127.0.0.1', identity, agent, ...options })
    servers.push(server)
    return server
  }

  const open = async (server: Server, options = {}) => {
    const client = await connect(server.port, options)
    clients.push(client)
    return client
  }

  const openAuthed = async (server: Server) => {
    const client = await open(server)
    client.auth(identity.token)
    await client.next()
    return client
  }

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.socket.terminate())
    await Promise.all(servers.splice(0).map((server) => server.close()))
  })

  it('replies auth.ok with AgentInfo for a valid token', async () => {
    const client = await open(await start())
    client.auth(identity.token)
    const reply = await client.next()

    expect(agentMessageSchema.safeParse(reply).success).toBe(true)
    expect(reply).toEqual({ type: 'auth.ok', info: { agentId: 'agent-1', ...agent } })
  })

  it.each([
    ['wrong token of same length', 'secret-token-valuX'],
    ['token of different length', 'x'],
  ])('rejects %s with auth.error and close 4001', async (_, token) => {
    const client = await open(await start())
    client.auth(token)

    expect(await client.next()).toEqual({ type: 'auth.error', reason: 'invalid_token' })
    expect(await client.closed).toBe(CLOSE_UNAUTHORIZED)
  })

  it('rejects a different protocol version with protocol_mismatch', async () => {
    const client = await open(await start())
    client.send({ type: 'auth', token: identity.token, protocol: 99 })

    expect(await client.next()).toEqual({ type: 'auth.error', reason: 'protocol_mismatch' })
    expect(await client.closed).toBe(CLOSE_UNAUTHORIZED)
  })

  it('closes the connection when no auth arrives in time', async () => {
    const client = await open(await start({ authTimeoutMs: 50 }))

    expect(await client.closed).toBe(CLOSE_AUTH_TIMEOUT)
  })

  it('drops oversized messages before auth (1009 Message Too Big)', async () => {
    const client = await open(await start())

    client.send('x'.repeat(MAX_CLIENT_MESSAGE_BYTES + 1))

    expect(await client.closed).toBe(1009)
  })

  it('answers error to messages before auth and malformed input, without crashing', async () => {
    const client = await open(await start())
    client.send({ type: 'apps.list', reqId: 'r1' })
    expect(await client.next()).toMatchObject({ type: 'error' })
    client.send('{not json')
    expect(await client.next()).toMatchObject({ type: 'error' })

    client.auth(identity.token)
    expect(await client.next()).toMatchObject({ type: 'auth.ok' })
    client.send('{not json')
    expect(await client.next()).toMatchObject({ type: 'error', message: 'malformed message' })
    client.send({ type: 'unknown.type' })
    expect(await client.next()).toMatchObject({ type: 'error' })
  })

  it('broadcasts only to authenticated clients and reports the count', async () => {
    const onClientCountChange = vi.fn()
    const server = await start({ onClientCountChange })
    const [first, second] = [await openAuthed(server), await openAuthed(server)]
    const pending = await open(server)
    expect(server.clientCount()).toBe(2)
    expect(onClientCountChange.mock.calls).toEqual([[1], [2]])

    const metrics = { type: 'metrics', data: { cpu: 1, memUsed: 2, memTotal: 4, ts: 5 } } as const
    server.broadcast(metrics)
    expect(await first.next()).toEqual(metrics)
    expect(await second.next()).toEqual(metrics)

    pending.auth(identity.token)
    expect(await pending.next()).toMatchObject({ type: 'auth.ok' })

    first.socket.close()
    await vi.waitFor(() => expect(onClientCountChange).toHaveBeenLastCalledWith(2))
    expect(onClientCountChange.mock.calls).toEqual([[1], [2], [3], [2]])
  })

  it('greets only the client that just authenticated', async () => {
    const greeting = { type: 'error', message: 'welcome' } as const
    const server = await start({ onClientAuthenticated: (send) => send(greeting) })
    const first = await openAuthed(server)
    expect(await first.next()).toEqual(greeting)

    const second = await openAuthed(server)
    expect(await second.next()).toEqual(greeting)
    const metrics = { type: 'metrics', data: { cpu: 1, memUsed: 2, memTotal: 4, ts: 5 } } as const
    server.broadcast(metrics)
    // The first client got no second greeting: its next message is the broadcast
    expect(await first.next()).toEqual(metrics)
  })

  it('dispatches to registered handlers and answers error for unhandled or failing ones', async () => {
    const router = createRouter()
    router.register('apps.list', ({ reqId }) => ({ type: 'apps.list.result', reqId, apps: [] }))
    router.register('app.open', () => {
      throw new Error('boom')
    })
    const client = await openAuthed(await start({ router }))

    client.send({ type: 'apps.list', reqId: 'r1' })
    expect(await client.next()).toEqual({ type: 'apps.list.result', reqId: 'r1', apps: [] })
    client.send({ type: 'app.icon', reqId: 'r2', appId: 'x' })
    expect(await client.next()).toMatchObject({ type: 'error', reqId: 'r2' })
    client.send({ type: 'app.open', reqId: 'r3', appId: 'x' })
    expect(await client.next()).toMatchObject({ type: 'error', reqId: 'r3' })
    client.auth(identity.token)
    expect(await client.next()).toMatchObject({ type: 'error' })
  })

  it('terminates sockets that do not answer heartbeat pings', async () => {
    const server = await start({ heartbeatMs: 30 })
    const alive = await openAuthed(server)
    const dead = await open(server, { autoPong: false })

    expect(await dead.closed).toBe(1006)
    expect(alive.socket.readyState).toBe(alive.socket.OPEN)
  })

  it('throws PortInUseError when the port is taken', async () => {
    const taken = await start()

    await expect(start({ port: taken.port })).rejects.toBeInstanceOf(PortInUseError)
    await expect(start({ port: taken.port })).rejects.toMatchObject({ code: 'EADDRINUSE' })
  })
})

describe('tokenMatches', () => {
  it('compares tokens safely regardless of length', () => {
    expect(tokenMatches('abc', 'abc')).toBe(true)
    expect(tokenMatches('abc', 'abd')).toBe(false)
    expect(tokenMatches('abc', 'abcdef')).toBe(false)
    expect(tokenMatches('abc', '')).toBe(false)
  })
})
