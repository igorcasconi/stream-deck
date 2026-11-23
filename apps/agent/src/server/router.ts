import type { AgentMessage, ClientMessage } from '@stream-deck/shared'

export type RequestMessage = Exclude<ClientMessage, { type: 'auth' }>
export type RequestType = RequestMessage['type']
export type Handler<T extends RequestType> = (
  message: Extract<RequestMessage, { type: T }>,
) => AgentMessage | Promise<AgentMessage>

export type Router = {
  register: <T extends RequestType>(type: T, handler: Handler<T>) => void
  dispatch: (message: ClientMessage) => Promise<AgentMessage>
}

type AnyHandler = (message: RequestMessage) => AgentMessage | Promise<AgentMessage>

export const errorMessage = (message: string, reqId?: string): AgentMessage => ({
  type: 'error',
  message,
  ...(reqId === undefined ? {} : { reqId }),
})

const reqIdOf = (message: ClientMessage): string | undefined =>
  'reqId' in message ? message.reqId : undefined

const runHandler = async (handler: AnyHandler, message: RequestMessage): Promise<AgentMessage> => {
  try {
    return await handler(message)
  } catch {
    return errorMessage('internal error', message.reqId)
  }
}

export const createRouter = (): Router => {
  // Mutable registry: handlers are registered after construction (apps handlers arrive in T17)
  const handlers = new Map<RequestType, AnyHandler>()

  return {
    register: (type, handler) => {
      handlers.set(type, handler as AnyHandler)
    },
    dispatch: async (message) => {
      if (message.type === 'auth') return errorMessage('already authenticated')
      const handler = handlers.get(message.type)
      if (!handler)
        return errorMessage(`unsupported message type: ${message.type}`, reqIdOf(message))
      return runHandler(handler, message)
    },
  }
}
