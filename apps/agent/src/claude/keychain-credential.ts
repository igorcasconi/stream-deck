import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'

// Absolute path: the LaunchAgent runs with a minimal PATH
const SECURITY = '/usr/bin/security'
const SECURITY_ARGS = ['find-generic-password', '-s', 'Claude Code-credentials', '-w']
/** A Keychain access prompt or a stuck CLI must not hang the usage service forever. */
export const SUBPROCESS_TIMEOUT_MS = 5_000

export type ExecFile = (
  file: string,
  args: readonly string[],
  options: { timeout: number },
) => Promise<{ stdout: string }>

export type CredentialDeps = {
  execFile?: ExecFile
  now?: () => number
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const parseSecret = (stdout: string): unknown => {
  try {
    return JSON.parse(stdout)
  } catch {
    return null
  }
}

/**
 * Claude Code's OAuth access token from the macOS Keychain, or null when missing or expired.
 * Read on every call and never kept, logged or refreshed: refreshing would spend Claude Code's
 * one-time refresh token and sign it out. Errors are swallowed whole, as their text may quote
 * the secret.
 */
export const readClaudeToken = async ({
  execFile = promisify(execFileCb),
  now = Date.now,
}: CredentialDeps = {}): Promise<string | null> => {
  const stdout = await execFile(SECURITY, SECURITY_ARGS, { timeout: SUBPROCESS_TIMEOUT_MS }).then(
    (result) => result.stdout,
    () => null,
  )
  const secret = stdout && parseSecret(stdout)
  if (!isRecord(secret) || !isRecord(secret.claudeAiOauth)) return null
  const { accessToken, expiresAt } = secret.claudeAiOauth
  if (typeof accessToken !== 'string' || accessToken.length === 0) return null
  if (typeof expiresAt !== 'number' || expiresAt <= now()) return null
  return accessToken
}
