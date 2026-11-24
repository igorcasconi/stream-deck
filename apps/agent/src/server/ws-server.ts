import { createServer as createHttpServer, type Server as HttpServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { WebSocket, WebSocketServer, type RawData } from 'ws'
import {
  AUTH_TIMEOUT_MS,
  parseClientMessage,
  type AgentInfo,
  type AgentMessage,
} from '@stream-deck/shared'
import type { Identity } from '../identity'
import { evaluateAuth } from './auth'
import { createRouter, errorMessage, type Router } from './router'

export const HEARTBEAT_INTERVAL_MS = 10_000
export const CLOSE_UNAUTHORIZED = 4001
export const CLOSE_AUTH_TIMEOUT = 4008
/** Client messages are tiny (< 200 B); anything bigger is dropped before auth (ws closes with 1009). */
export const MAX_CLIENT_MESSAGE_BYTES = 16 * 1024

export class PortInUseError extends Error {
  readonly code = 'EADDRINUSE'
  readonly port: number

  constructor(port: number) {
    super(`Port ${port} is already in use`)
    this.name = 'PortInUseError'
    this.port = port
  }
}

export type AgentMeta = Omit<AgentInfo, 'agentId'>

export type ServerOptions = {
  port: number
  host?: string
  identity: Identity
  agent: AgentMeta
  router?: Router
  authTimeoutMs?: number
  heartbeatMs?: number
  onClientCountChange?: (count: number) => void
  /** Right after a client authenticates, with a sender that reaches only that client. */
  onClientAuthenticated?: (send: (message: AgentMessage) => void) => void
}

export type Server = {
  port: number
  router: Router
  clientCount: () => number
  broadcast: (message: AgentMessage) => void
  close: () => Promise<void>
}

// Per-connection state is mutated in place by socket events (auth, pong)
type ClientState = { authenticated: boolean; alive: boolean; authTimer: NodeJS.Timeout }

const listen = (http: HttpServer, port: number, host?: string): Promise<number> =>
  new Promise((resolve, reject) => {
    const onError = (error: NodeJS.ErrnoException) => {
      reject(error.code === 'EADDRINUSE' ? new PortInUseError(port) : error)
    }
    http.once('error', onError)
    http.listen({ port, host }, () => {
      http.off('error', onError)
      resolve((http.address() as AddressInfo).port)
    })
  })

const rawToString = (data: RawData): string => {
  if (Array.isArray(data)) return Buffer.concat(data).toString()
  if (Buffer.isBuffer(data)) return data.toString()
  return Buffer.from(data).toString()
}

const send = (socket: WebSocket, message: AgentMessage): void => {
  if (socket.readyState !== WebSocket.OPEN) return
  socket.send(JSON.stringify(message))
}

export const createServer = async ({
  port,
  host,
  identity,
  agent,
  router = createRouter(),
  authTimeoutMs = AUTH_TIMEOUT_MS,
  heartbeatMs = HEARTBEAT_INTERVAL_MS,
  onClientCountChange,
  onClientAuthenticated,
}: ServerOptions): Promise<Server> => {
  const http = createHttpServer()
  const boundPort = await listen(http, port, host)
  const wss = new WebSocketServer({ server: http, maxPayload: MAX_CLIENT_MESSAGE_BYTES })
  const clients = new Map<WebSocket, ClientState>()
  const info: AgentInfo = { agentId: identity.agentId, ...agent }

  const clientCount = () => [...clients.values()].filter((state) => state.authenticated).length
  const notifyCount = () => onClientCountChange?.(clientCount())

  const handleAuth = (socket: WebSocket, state: ClientState, raw: string) => {
    const outcome = evaluateAuth(raw, identity.token)
    if (outcome.kind === 'not_auth') return send(socket, errorMessage('authenticate first'))
    clearTimeout(state.authTimer)
    if (outcome.kind === 'rejected') {
      send(socket, { type: 'auth.error', reason: outcome.reason })
      socket.close(CLOSE_UNAUTHORIZED, outcome.reason)
      return
    }
    state.authenticated = true
    send(socket, { type: 'auth.ok', info })
    notifyCount()
    onClientAuthenticated?.((message) => send(socket, message))
  }

  const handleMessage = async (socket: WebSocket, state: ClientState, raw: string) => {
    if (!state.authenticated) return handleAuth(socket, state, raw)
    const message = parseClientMessage(raw)
    if (!message) return send(socket, errorMessage('malformed message'))
    send(socket, await router.dispatch(message))
  }

  const handleClose = (socket: WebSocket, state: ClientState) => {
    clearTimeout(state.authTimer)
    clients.delete(socket)
    if (state.authenticated) notifyCount()
  }

  wss.on('connection', (socket) => {
    const authTimer = setTimeout(
      () => socket.close(CLOSE_AUTH_TIMEOUT, 'auth timeout'),
      authTimeoutMs,
    )
    const state: ClientState = { authenticated: false, alive: true, authTimer }
    clients.set(socket, state)
    socket.on('pong', () => {
      state.alive = true
    })
    socket.on('message', (data) => void handleMessage(socket, state, rawToString(data)))
    socket.on('close', () => handleClose(socket, state))
    socket.on('error', () => socket.terminate())
  })

  const sweep = () =>
    clients.forEach((state, socket) => {
      if (!state.alive) return socket.terminate()
      state.alive = false
      socket.ping()
    })
  const heartbeat = setInterval(sweep, heartbeatMs)

  const broadcast = (message: AgentMessage) =>
    clients.forEach((state, socket) => {
      if (state.authenticated) send(socket, message)
    })

  const close = async () => {
    clearInterval(heartbeat)
    clients.forEach((_, socket) => socket.terminate())
    await new Promise<void>((resolve) => wss.close(() => resolve()))
    http.closeAllConnections()
    await new Promise<void>((resolve, reject) =>
      http.close((error) => (error ? reject(error) : resolve())),
    )
  }

  return { port: boundPort, router, clientCount, broadcast, close }
}
