import type { AgentMessage } from '@stream-deck/shared'
import { PROTOCOL_VERSION, parseAgentMessage } from '@stream-deck/shared'

/** Subset of the WebSocket API the connection layer uses (RN global WebSocket satisfies it). */
export type SocketLike = Pick<
  WebSocket,
  'send' | 'close' | 'onopen' | 'onmessage' | 'onclose' | 'onerror'
>

export type WebSocketCtor = new (url: string) => SocketLike

export interface AgentAddress {
  host: string
  port: number
  token: string
}

/** Agent closes with 4001 when the token is invalid. */
export const CLOSE_UNAUTHORIZED = 4001

export const agentUrl = ({ host, port }: AgentAddress): string => `ws://${host}:${port}`

export const authMessage = (token: string): string =>
  JSON.stringify({ type: 'auth', token, protocol: PROTOCOL_VERSION })

export const readAgentMessage = (event: MessageEvent): AgentMessage | null =>
  typeof event.data === 'string' ? parseAgentMessage(event.data) : null

/** Detaches handlers first so a late close/error event can't reach stale callbacks. */
export const disposeSocket = (socket: SocketLike): void => {
  socket.onopen = null
  socket.onmessage = null
  socket.onclose = null
  socket.onerror = null
  socket.close()
}

export const sameAgentAddress = (a: AgentAddress, b: AgentAddress): boolean =>
  a.host === b.host && a.port === b.port && a.token === b.token
