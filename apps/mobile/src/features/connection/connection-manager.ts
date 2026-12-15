import type { AgentMessage, ClientMessage } from '@stream-deck/shared'
import { COMMAND_TIMEOUT_MS } from '@stream-deck/shared'
import type { ProfileId } from '@/features/profiles/store'
import { createId } from '@/lib/id'
import { backoffDelay } from './backoff'
import type { AgentAddress, SocketLike, WebSocketCtor } from './socket'
import {
  CLOSE_UNAUTHORIZED,
  agentUrl,
  authMessage,
  disposeSocket,
  readAgentMessage,
  sameAgentAddress,
} from './socket'
import type { ConnectionStatus, ConnectionStoreApi } from './store'
import { useConnectionStore } from './store'

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never

/** Client request without `reqId` — the manager assigns it. */
export type RequestMessage = DistributiveOmit<Exclude<ClientMessage, { type: 'auth' }>, 'reqId'>

export type ResponseFor<M extends RequestMessage> = Extract<
  AgentMessage,
  { type: `${M['type']}.result` }
>

export interface ConnectionTarget extends AgentAddress {
  id: ProfileId
}

export type RequestErrorCode = 'not_online' | 'timeout' | 'closed' | 'agent_error'

export class RequestError extends Error {
  readonly code: RequestErrorCode

  constructor(code: RequestErrorCode, message: string = code) {
    super(message)
    this.name = 'RequestError'
    this.code = code
  }
}

export interface ConnectionManager {
  /** Idempotent for the same address; a new host/port/token (re-pair) reconnects. Retries an `unauthorized` profile. */
  connect: (target: ConnectionTarget) => void
  /** Closes the socket, stops retries, status → `idle`. */
  disconnect: (profileId: ProfileId) => void
  request: <M extends RequestMessage>(profileId: ProfileId, msg: M) => Promise<ResponseFor<M>>
  /** AppState `active`: retry now with backoff reset. */
  reconnectNow: () => void
  /** NetInfo: `false` → `offline` and no retries; `true` → reconnect offline profiles. */
  setNetworkAvailable: (available: boolean) => void
  dispose: () => void
}

export interface ConnectionManagerDeps {
  WebSocketImpl?: WebSocketCtor
  random?: () => number
  store?: ConnectionStoreApi
}

interface Pending {
  expect: string
  resolve: (msg: AgentMessage) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

interface Session {
  readonly target: ConnectionTarget
  socket: SocketLike | null
  retryTimer: ReturnType<typeof setTimeout> | null
  attempt: number
  readonly pending: Map<string, Pending>
}

export const createConnectionManager = ({
  WebSocketImpl = globalThis.WebSocket,
  random = Math.random,
  store = useConnectionStore,
}: ConnectionManagerDeps = {}): ConnectionManager => {
  const sessions = new Map<ProfileId, Session>()
  let networkAvailable = true

  const statusOf = (id: ProfileId) => store.getState().connections[id]?.status
  const setStatus = (id: ProfileId, status: ConnectionStatus) =>
    store.getState().setStatus(id, status)

  const failPending = (session: Session, code: RequestErrorCode) => {
    session.pending.forEach(({ reject, timer }) => {
      clearTimeout(timer)
      reject(new RequestError(code))
    })
    session.pending.clear()
  }

  const clearRetry = (session: Session) => {
    if (session.retryTimer) clearTimeout(session.retryTimer)
    session.retryTimer = null
  }

  const teardown = (session: Session) => {
    clearRetry(session)
    if (session.socket) disposeSocket(session.socket)
    session.socket = null
    failPending(session, 'closed')
  }

  const settle = (session: Session, msg: AgentMessage) => {
    const reqId = 'reqId' in msg ? msg.reqId : undefined
    const pending = reqId ? session.pending.get(reqId) : undefined
    if (!reqId || !pending) return
    session.pending.delete(reqId)
    clearTimeout(pending.timer)
    if (msg.type === 'error') return pending.reject(new RequestError('agent_error', msg.message))
    if (msg.type !== pending.expect) return pending.reject(new RequestError('agent_error'))
    pending.resolve(msg)
  }

  const handleMessage = (session: Session, msg: AgentMessage) => {
    const { id } = session.target
    switch (msg.type) {
      case 'auth.ok':
        session.attempt = 0
        store.getState().setInfo(id, msg.info)
        return setStatus(id, 'online')
      case 'auth.error':
        teardown(session)
        return setStatus(id, 'unauthorized')
      case 'metrics':
        return store.getState().setMetrics(id, msg.data)
      case 'audio.state':
        return store.getState().setAudio(id, msg.state)
      case 'media.state':
        return store.getState().setMedia(id, msg.media, msg.artwork)
      case 'claude.usage':
        return store.getState().setClaude(id, msg.usage)
      default:
        return settle(session, msg)
    }
  }

  const scheduleRetry = (session: Session) => {
    const delay = backoffDelay(session.attempt, random)
    session.attempt += 1
    setStatus(session.target.id, 'reconnecting')
    session.retryTimer = setTimeout(() => open(session, 'reconnecting'), delay)
  }

  const handleClose = (session: Session, code: number) => {
    session.socket = null
    failPending(session, 'closed')
    if (code === CLOSE_UNAUTHORIZED) return setStatus(session.target.id, 'unauthorized')
    if (!networkAvailable) return setStatus(session.target.id, 'offline')
    scheduleRetry(session)
  }

  function open(session: Session, status: ConnectionStatus) {
    clearRetry(session)
    setStatus(session.target.id, status)
    const socket = new WebSocketImpl(agentUrl(session.target))
    session.socket = socket
    socket.onopen = () => socket.send(authMessage(session.target.token))
    socket.onmessage = (event) => {
      const msg = readAgentMessage(event)
      if (msg) handleMessage(session, msg)
    }
    socket.onclose = (event) => handleClose(session, event.code)
  }

  const connect = ({ id, host, port, token }: ConnectionTarget) => {
    const target = { id, host, port, token }
    const existing = sessions.get(id)
    if (existing && sameAgentAddress(existing.target, target) && statusOf(id) !== 'unauthorized') {
      return
    }
    if (existing) teardown(existing)
    const session: Session = {
      target,
      socket: null,
      retryTimer: null,
      attempt: 0,
      pending: new Map(),
    }
    sessions.set(id, session)
    if (!networkAvailable) return setStatus(id, 'offline')
    open(session, 'connecting')
  }

  const disconnect = (profileId: ProfileId) => {
    const session = sessions.get(profileId)
    if (!session) return
    teardown(session)
    sessions.delete(profileId)
    store.getState().reset(profileId)
  }

  const request = <M extends RequestMessage>(profileId: ProfileId, msg: M) => {
    const session = sessions.get(profileId)
    const socket = session?.socket
    if (!session || !socket || statusOf(profileId) !== 'online') {
      return Promise.reject(new RequestError('not_online'))
    }
    const reqId = createId()
    return new Promise<ResponseFor<M>>((resolve, reject) => {
      const timer = setTimeout(() => {
        session.pending.delete(reqId)
        reject(new RequestError('timeout'))
      }, COMMAND_TIMEOUT_MS)
      session.pending.set(reqId, {
        expect: `${msg.type}.result`,
        resolve: (reply) => resolve(reply as ResponseFor<M>),
        reject,
        timer,
      })
      socket.send(JSON.stringify({ ...msg, reqId }))
    })
  }

  const reconnectNow = () => {
    if (!networkAvailable) return
    sessions.forEach((session) => {
      const status = statusOf(session.target.id)
      if (status === 'online' || status === 'unauthorized') return
      session.attempt = 0
      if (session.socket) return
      open(session, 'reconnecting')
    })
  }

  const suspend = (session: Session) => {
    if (statusOf(session.target.id) === 'unauthorized') return
    teardown(session)
    setStatus(session.target.id, 'offline')
  }

  const resume = (session: Session) => {
    if (statusOf(session.target.id) !== 'offline') return
    session.attempt = 0
    open(session, 'connecting')
  }

  const setNetworkAvailable = (available: boolean) => {
    if (available === networkAvailable) return
    networkAvailable = available
    sessions.forEach(available ? resume : suspend)
  }

  const dispose = () => {
    sessions.forEach((session) => disconnect(session.target.id))
    networkAvailable = true
  }

  return { connect, disconnect, request, reconnectNow, setNetworkAvailable, dispose }
}

export const connectionManager = createConnectionManager()
