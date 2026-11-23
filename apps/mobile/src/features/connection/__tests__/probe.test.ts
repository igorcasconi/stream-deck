import { PROTOCOL_VERSION } from '@stream-deck/shared'
import { ProbeError, probeAgent } from '../probe'
import { FakeWebSocket, agentInfo } from './fake-web-socket'

const address = { host: '10.0.0.2', port: 4455, token: 'tok' }
const probe = () => probeAgent(address, { WebSocketImpl: FakeWebSocket })

beforeEach(() => {
  jest.useFakeTimers()
  FakeWebSocket.reset()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('probeAgent', () => {
  it('resolves agent info on auth.ok and closes the socket', async () => {
    const result = probe()
    const socket = FakeWebSocket.last
    socket.open()
    expect(socket.sent).toEqual([{ type: 'auth', token: 'tok', protocol: PROTOCOL_VERSION }])

    socket.receive({ type: 'auth.ok', info: agentInfo })

    await expect(result).resolves.toEqual(agentInfo)
    expect(socket.closed).toBe(true)
  })

  it.each([
    ['auth.error invalid_token', 'unauthorized'],
    ['auth.error protocol_mismatch', 'protocol_mismatch'],
    ['close 4001', 'unauthorized'],
    ['close 1006', 'unreachable'],
  ] as const)('%s → %s', async (event, code) => {
    const result = probe()
    const socket = FakeWebSocket.last
    socket.open()

    if (event === 'auth.error invalid_token') {
      socket.receive({ type: 'auth.error', reason: 'invalid_token' })
    }
    if (event === 'auth.error protocol_mismatch') {
      socket.receive({ type: 'auth.error', reason: 'protocol_mismatch' })
    }
    if (event === 'close 4001') socket.serverClose(4001)
    if (event === 'close 1006') socket.serverClose(1006)

    await expect(result).rejects.toEqual(new ProbeError(code))
    expect(socket.closed).toBe(true)
  })

  it('rejects with timeout after 5s without a reply', async () => {
    const result = probe()
    const socket = FakeWebSocket.last
    socket.open()

    jest.advanceTimersByTime(5000)

    await expect(result).rejects.toMatchObject({ code: 'timeout' })
    expect(socket.closed).toBe(true)
  })
})
