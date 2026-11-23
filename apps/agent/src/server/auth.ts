import { createHash, timingSafeEqual } from 'node:crypto'
import { PROTOCOL_VERSION, parseClientMessage, type AgentMessage } from '@stream-deck/shared'

export type AuthErrorReason = Extract<AgentMessage, { type: 'auth.error' }>['reason']

export type AuthOutcome =
  { kind: 'ok' } | { kind: 'rejected'; reason: AuthErrorReason } | { kind: 'not_auth' }

const digest = (value: string): Buffer => createHash('sha256').update(value).digest()

// Hashing first gives equal-length buffers, so timingSafeEqual never throws on length mismatch
// and the comparison does not leak the expected token length.
export const tokenMatches = (expected: string, received: string): boolean =>
  timingSafeEqual(digest(expected), digest(received))

const readJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return undefined
  }
}

const isAuthWithOtherProtocol = (raw: string): boolean => {
  const value = readJson(raw)
  if (typeof value !== 'object' || value === null) return false
  const { type, protocol } = value as Record<string, unknown>
  return type === 'auth' && protocol !== PROTOCOL_VERSION
}

export const evaluateAuth = (raw: string, token: string): AuthOutcome => {
  const message = parseClientMessage(raw)
  if (message?.type === 'auth') {
    return tokenMatches(token, message.token)
      ? { kind: 'ok' }
      : { kind: 'rejected', reason: 'invalid_token' }
  }
  if (isAuthWithOtherProtocol(raw)) return { kind: 'rejected', reason: 'protocol_mismatch' }
  return { kind: 'not_auth' }
}
