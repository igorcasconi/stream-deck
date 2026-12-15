import { COMMAND_TIMEOUT_MS, PROTOCOL_VERSION } from '@stream-deck/shared'
import type { ConnectionTarget } from '../connection-manager'
import { RequestError, createConnectionManager } from '../connection-manager'
import { createConnectionStore } from '../store'
import { FakeWebSocket, agentInfo } from './fake-web-socket'

const target: ConnectionTarget = { id: 'p1', host: '192.168.0.10', port: 4455, token: 'tok' }

const setup = () => {
  const store = createConnectionStore()
  const manager = createConnectionManager({
    WebSocketImpl: FakeWebSocket,
    random: () => 0.5,
    store,
  })
  const status = () => store.getState().connections[target.id]?.status
  return { store, manager, status }
}

const socketCount = () => FakeWebSocket.instances.length

/** Asserts the next socket is created exactly `delay` ms after now. */
const expectRetryAfter = (delay: number) => {
  const before = socketCount()
  jest.advanceTimersByTime(delay - 1)
  expect(socketCount()).toBe(before)
  jest.advanceTimersByTime(1)
  expect(socketCount()).toBe(before + 1)
}

beforeEach(() => {
  jest.useFakeTimers()
  FakeWebSocket.reset()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('ConnectionManager', () => {
  it('authenticates on open and goes online with agent info', () => {
    const { store, manager, status } = setup()
    manager.connect(target)

    expect(FakeWebSocket.last.url).toBe('ws://192.168.0.10:4455')
    expect(status()).toBe('connecting')
    FakeWebSocket.last.open()
    expect(FakeWebSocket.last.sent).toEqual([
      { type: 'auth', token: 'tok', protocol: PROTOCOL_VERSION },
    ])
    FakeWebSocket.last.receive({ type: 'auth.ok', info: agentInfo })

    expect(status()).toBe('online')
    expect(store.getState().connections.p1.info).toEqual(agentInfo)
  })

  it('backs off 1s, 2s, 4s… capped at 30s and resets after a successful auth', () => {
    const { manager, status } = setup()
    manager.connect(target)

    for (const delay of [1000, 2000, 4000, 8000, 16_000, 30_000, 30_000]) {
      FakeWebSocket.last.serverClose()
      expect(status()).toBe('reconnecting')
      expectRetryAfter(delay)
    }

    FakeWebSocket.last.accept()
    expect(status()).toBe('online')
    FakeWebSocket.last.serverClose()
    expectRetryAfter(1000)
  })

  it('stores metrics pushed by the agent', () => {
    const { store, manager } = setup()
    manager.connect(target)
    FakeWebSocket.last.accept()
    const data = { cpu: 12.5, memUsed: 4e9, memTotal: 16e9, ts: 1 }

    FakeWebSocket.last.receive({ type: 'metrics', data })

    expect(store.getState().connections.p1.metrics).toEqual(data)
  })

  it('stores the audio state pushed by the agent and forgets it on disconnect', () => {
    const { store, manager } = setup()
    manager.connect(target)
    FakeWebSocket.last.accept()
    const state = { outputMuted: true, inputMuted: null }

    FakeWebSocket.last.receive({ type: 'audio.state', state })
    expect(store.getState().connections.p1.audio).toEqual(state)

    manager.disconnect('p1')
    expect(store.getState().connections.p1.audio).toBeNull()
  })

  it('stores now playing, keeping the artwork until the agent replaces or clears it', () => {
    const { store, manager } = setup()
    manager.connect(target)
    FakeWebSocket.last.accept()
    const media = {
      title: 'Ogum Ogum',
      artist: 'Criolo',
      album: 'Sobre Viver',
      appName: 'Google Chrome',
      durationSec: 230,
      elapsedSec: 0,
      elapsedAt: 1,
      playing: true,
    }
    const artwork = { mime: 'image/jpeg', data: '/9j/' }
    const current = () => store.getState().connections.p1.media

    FakeWebSocket.last.receive({ type: 'media.state', media, artwork })
    expect(current()).toEqual({ ...media, artwork })

    FakeWebSocket.last.receive({ type: 'media.state', media: { ...media, playing: false } })
    expect(current()).toEqual({ ...media, playing: false, artwork })

    FakeWebSocket.last.receive({ type: 'media.state', media, artwork: null })
    expect(current()?.artwork).toBeNull()

    FakeWebSocket.last.receive({ type: 'media.state', media: null, artwork: null })
    expect(current()).toBeNull()

    FakeWebSocket.last.receive({ type: 'media.state', media, artwork })
    manager.disconnect('p1')
    expect(current()).toBeNull()
  })

  it('stores the claude usage, null hiding it, and keeps it on disconnect (shown dimmed)', () => {
    const { store, manager } = setup()
    manager.connect(target)
    FakeWebSocket.last.accept()
    const usage = {
      today: { tokens: 340_000, percent: 12 },
      week: { tokens: 1_200_000, percent: null },
    }
    const current = () => store.getState().connections.p1.claude

    expect(current()).toBeNull()
    FakeWebSocket.last.receive({ type: 'claude.usage', usage })
    expect(current()).toEqual(usage)

    manager.disconnect('p1')
    expect(current()).toEqual(usage)
    expect(store.getState().connections.p1.media).toBeNull()

    manager.connect(target)
    FakeWebSocket.last.accept()
    FakeWebSocket.last.receive({ type: 'claude.usage', usage: null })
    expect(current()).toBeNull()
  })

  it('close 4001 → unauthorized with no further attempts', () => {
    const { manager, status } = setup()
    manager.connect(target)
    FakeWebSocket.last.open()

    FakeWebSocket.last.serverClose(4001)
    jest.advanceTimersByTime(120_000)

    expect(status()).toBe('unauthorized')
    expect(socketCount()).toBe(1)
  })

  it('auth.error → unauthorized, closes the socket and never retries', () => {
    const { manager, status } = setup()
    manager.connect(target)
    FakeWebSocket.last.open()

    FakeWebSocket.last.receive({ type: 'auth.error', reason: 'invalid_token' })
    jest.advanceTimersByTime(120_000)

    expect(status()).toBe('unauthorized')
    expect(FakeWebSocket.last.closed).toBe(true)
    expect(socketCount()).toBe(1)
  })

  it('close 4008 (auth timeout) is transient and retries with backoff', () => {
    const { manager, status } = setup()
    manager.connect(target)

    FakeWebSocket.last.serverClose(4008)

    expect(status()).toBe('reconnecting')
    expectRetryAfter(1000)
  })

  it('request adds a reqId and resolves with the matching reply', async () => {
    const { manager } = setup()
    manager.connect(target)
    const socket = FakeWebSocket.last
    socket.accept()

    const list = manager.request('p1', { type: 'apps.list' })
    const open = manager.request('p1', { type: 'app.open', appId: 'calc' })
    const [listReq, openReq] = socket.sent.slice(1) as { reqId: string }[]
    expect(listReq).toEqual({ type: 'apps.list', reqId: expect.any(String) })
    expect(openReq.reqId).not.toBe(listReq.reqId)

    socket.receive({ type: 'app.open.result', reqId: openReq.reqId, ok: true })
    socket.receive({ type: 'apps.list.result', reqId: listReq.reqId, apps: [] })

    await expect(open).resolves.toEqual({ type: 'app.open.result', reqId: openReq.reqId, ok: true })
    await expect(list).resolves.toMatchObject({ apps: [] })
  })

  it('request rejects on agent error, timeout at 5s, socket close and when not online', async () => {
    const { manager } = setup()
    await expect(manager.request('p1', { type: 'apps.list' })).rejects.toMatchObject({
      code: 'not_online',
    })
    manager.connect(target)
    const socket = FakeWebSocket.last
    socket.accept()

    const failed = manager.request('p1', { type: 'apps.list' })
    const { reqId } = socket.sent.at(-1) as { reqId: string }
    socket.receive({ type: 'error', reqId, message: 'boom' })
    await expect(failed).rejects.toEqual(new RequestError('agent_error', 'boom'))

    const timedOut = manager.request('p1', { type: 'apps.list' })
    jest.advanceTimersByTime(COMMAND_TIMEOUT_MS - 1)
    const closed = manager.request('p1', { type: 'apps.list' })
    jest.advanceTimersByTime(1)
    await expect(timedOut).rejects.toMatchObject({ code: 'timeout' })

    socket.serverClose()
    await expect(closed).rejects.toMatchObject({ code: 'closed' })
  })

  it('network offline → offline without retries; back online reconnects', () => {
    const { manager, status } = setup()
    manager.connect(target)
    FakeWebSocket.last.accept()

    manager.setNetworkAvailable(false)
    jest.advanceTimersByTime(120_000)

    expect(status()).toBe('offline')
    expect(FakeWebSocket.last.closed).toBe(true)
    expect(socketCount()).toBe(1)

    manager.reconnectNow()
    expect(socketCount()).toBe(1)

    manager.setNetworkAvailable(true)
    expect(socketCount()).toBe(2)
    expect(status()).toBe('connecting')
  })

  it('reconnectNow retries immediately and resets the backoff', () => {
    const { manager, status } = setup()
    manager.connect(target)
    for (const delay of [1000, 2000, 4000]) {
      FakeWebSocket.last.serverClose()
      jest.advanceTimersByTime(delay)
    }
    FakeWebSocket.last.serverClose()
    const before = socketCount()

    manager.reconnectNow()

    expect(socketCount()).toBe(before + 1)
    expect(status()).toBe('reconnecting')
    FakeWebSocket.last.serverClose()
    expectRetryAfter(1000)
  })

  it('reconnects when the address changes (re-pair) and disconnect goes idle', () => {
    const { manager, status } = setup()
    manager.connect(target)
    const first = FakeWebSocket.last
    first.accept()

    manager.connect({ ...target })
    expect(socketCount()).toBe(1)

    manager.connect({ ...target, host: '192.168.0.99', token: 'tok2' })
    expect(first.closed).toBe(true)
    expect(FakeWebSocket.last.url).toBe('ws://192.168.0.99:4455')
    FakeWebSocket.last.open()
    expect(FakeWebSocket.last.sent[0]).toMatchObject({ token: 'tok2' })

    manager.disconnect('p1')
    jest.advanceTimersByTime(120_000)
    expect(status()).toBe('idle')
    expect(socketCount()).toBe(2)
  })
})
