import type { AgentInfo } from '@stream-deck/shared'
import { COMMAND_TIMEOUT_MS } from '@stream-deck/shared'
import type { AgentAddress, WebSocketCtor } from './socket'
import {
  CLOSE_UNAUTHORIZED,
  agentUrl,
  authMessage,
  disposeSocket,
  readAgentMessage,
} from './socket'

export type ProbeErrorCode = 'unauthorized' | 'unreachable' | 'timeout' | 'protocol_mismatch'

export class ProbeError extends Error {
  readonly code: ProbeErrorCode

  constructor(code: ProbeErrorCode) {
    super(code)
    this.name = 'ProbeError'
    this.code = code
  }
}

export const PROBE_TIMEOUT_MS = COMMAND_TIMEOUT_MS

export interface ProbeDeps {
  WebSocketImpl?: WebSocketCtor
  timeoutMs?: number
}

/** One-shot auth handshake (pairing): resolves AgentInfo or rejects with ProbeError; always closes the socket. */
export const probeAgent = (
  address: AgentAddress,
  { WebSocketImpl = globalThis.WebSocket, timeoutMs = PROBE_TIMEOUT_MS }: ProbeDeps = {},
): Promise<AgentInfo> =>
  new Promise((resolve, reject) => {
    const socket = new WebSocketImpl(agentUrl(address))
    const finish = (settle: () => void) => {
      clearTimeout(timer)
      disposeSocket(socket)
      settle()
    }
    const fail = (code: ProbeErrorCode) => finish(() => reject(new ProbeError(code)))
    const timer = setTimeout(() => fail('timeout'), timeoutMs)

    socket.onopen = () => socket.send(authMessage(address.token))
    socket.onmessage = (event) => {
      const msg = readAgentMessage(event)
      if (msg?.type === 'auth.ok') return finish(() => resolve(msg.info))
      if (msg?.type !== 'auth.error') return
      fail(msg.reason === 'protocol_mismatch' ? 'protocol_mismatch' : 'unauthorized')
    }
    socket.onclose = (event) =>
      fail(event.code === CLOSE_UNAUTHORIZED ? 'unauthorized' : 'unreachable')
  })
