import { afterEach, describe, expect, it, vi } from 'vitest'
import { readClaudeToken } from '../../src/claude/keychain-credential'

const NOW = Date.parse('2026-12-15T20:00:00Z')
const TOKEN = 'sk-ant-oat01-fake-token-for-tests'

const secret = (oauth: Record<string, unknown>) =>
  JSON.stringify({ claudeAiOauth: { refreshToken: 'sk-ant-ort01-fake', ...oauth } })

const keychain = (stdout: string) => vi.fn(async () => ({ stdout }))

describe('readClaudeToken', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reads the Claude Code credential with security, without a shell', async () => {
    const execFile = keychain(secret({ accessToken: TOKEN, expiresAt: NOW + 60_000 }))
    await expect(readClaudeToken({ execFile, now: () => NOW })).resolves.toBe(TOKEN)
    expect(execFile).toHaveBeenCalledWith(
      '/usr/bin/security',
      ['find-generic-password', '-s', 'Claude Code-credentials', '-w'],
      { timeout: 5_000 },
    )
  })

  it('returns null for an expired token (Claude Code refreshes it, never the agent)', async () => {
    const execFile = keychain(secret({ accessToken: TOKEN, expiresAt: NOW }))
    await expect(readClaudeToken({ execFile, now: () => NOW })).resolves.toBeNull()
  })

  it('returns null without an access token or with an invalid secret', async () => {
    const noToken = keychain(secret({ expiresAt: NOW + 60_000 }))
    await expect(readClaudeToken({ execFile: noToken, now: () => NOW })).resolves.toBeNull()
    const garbage = keychain('not json')
    await expect(readClaudeToken({ execFile: garbage, now: () => NOW })).resolves.toBeNull()
  })

  it('returns null when the keychain has no such item', async () => {
    const execFile = vi.fn(async () => {
      throw new Error('security: SecKeychainSearchCopyNext: The specified item could not be found')
    })
    await expect(readClaudeToken({ execFile, now: () => NOW })).resolves.toBeNull()
  })

  it('never writes the secret to the console', async () => {
    const spies = (['log', 'error', 'warn', 'info'] as const).map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    )
    const execFiles = [
      keychain(secret({ accessToken: TOKEN, expiresAt: NOW + 60_000 })),
      keychain(secret({ accessToken: TOKEN, expiresAt: NOW - 1 })),
      keychain(`${TOKEN} not json`),
    ]
    for (const execFile of execFiles) await readClaudeToken({ execFile, now: () => NOW })
    spies.forEach((spy) => expect(spy).not.toHaveBeenCalled())
  })
})
