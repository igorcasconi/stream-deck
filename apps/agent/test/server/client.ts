import { once } from 'node:events'
import { WebSocket, type ClientOptions } from 'ws'
import { PROTOCOL_VERSION, parseAgentMessage, type AgentMessage } from '@stream-deck/shared'

export type TestClient = {
  socket: WebSocket
  send: (payload: unknown) => void
  auth: (token: string) => void
  next: () => Promise<AgentMessage>
  closed: Promise<number>
}

// Every received frame must validate against the shared agent schema
const parseOrThrow = (raw: string): AgentMessage => {
  const message = parseAgentMessage(raw)
  if (!message) throw new Error(`invalid agent message: ${raw}`)
  return message
}

export const connect = async (port: number, options: ClientOptions = {}): Promise<TestClient> => {
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, options)
  const inbox: string[] = []
  const waiters: ((raw: string) => void)[] = []

  socket.on('message', (data) => {
    const raw = data.toString()
    const waiter = waiters.shift()
    if (waiter) return waiter(raw)
    inbox.push(raw)
  })
  const closed = new Promise<number>((resolve) => socket.on('close', (code) => resolve(code)))
  await once(socket, 'open')

  const send = (payload: unknown) =>
    socket.send(typeof payload === 'string' ? payload : JSON.stringify(payload))

  const next = () => {
    const raw = inbox.shift()
    if (raw !== undefined) return Promise.resolve(parseOrThrow(raw))
    return new Promise<AgentMessage>((resolve, reject) =>
      waiters.push((value) => {
        try {
          resolve(parseOrThrow(value))
        } catch (error) {
          reject(error)
        }
      }),
    )
  }

  const auth = (token: string) => send({ type: 'auth', token, protocol: PROTOCOL_VERSION })

  return { socket, send, auth, next, closed }
}
