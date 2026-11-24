import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { decodePairing, type PairingPayload } from '@stream-deck/shared'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runPair } from '../../src/commands/pair'
import { runStart } from '../../src/commands/start'
import { loadOrCreateIdentity } from '../../src/identity'

// Render the raw payload instead of QR art so the test can read what the QR encodes
vi.mock('qrcode', () => ({
  default: { toString: async (payload: string) => `QR<${payload}>` },
}))

const HOST = '127.0.0.1'

const payloadIn = (output: string): PairingPayload => {
  const raw = output.match(/QR<(.+)>/)?.[1]
  if (!raw) throw new Error(`no payload in: ${output}`)
  const decoded = decodePairing(raw)
  if (!decoded) throw new Error(`invalid payload: ${raw}`)
  return decoded
}

describe('runPair', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'pair-test-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  const pair = async () => {
    const logs: string[] = []
    const code = await runPair({ configDir: dir, host: HOST, log: (m) => logs.push(m) })
    return { code, output: logs.join('\n') }
  }

  it('prints the same agentId/token as `start`, with the saved port', async () => {
    const startLogs: string[] = []
    const start = runStart(
      { name: 'start', port: 0, host: HOST },
      {
        configDir: dir,
        log: (m) => startLogs.push(m),
        waitForShutdown: () => Promise.resolve(),
        apps: {
          listApps: async () => [],
          launch: async () => ({ ok: true }),
          icon: async () => null,
        },
      },
    )
    await expect(start).resolves.toBe(0)

    const { code, output } = await pair()

    const fromStart = payloadIn(startLogs.join('\n'))
    const fromPair = payloadIn(output)
    const identity = await loadOrCreateIdentity({ dir })
    expect(code).toBe(0)
    expect(fromPair).toMatchObject({ id: fromStart.id, t: fromStart.t, h: HOST, p: identity.port })
    expect(output).toContain(`Agent address: ${HOST}:${identity.port}`)
  })

  it('does not rotate the identity', async () => {
    await pair()
    const before = await readFile(path.join(dir, 'config.json'), 'utf8')

    await pair()

    await expect(readFile(path.join(dir, 'config.json'), 'utf8')).resolves.toBe(before)
  })

  it('exits 1 on an invalid host', async () => {
    const errors: string[] = []
    const code = await runPair({
      configDir: dir,
      host: 'not-an-ip',
      logError: (m) => errors.push(m),
    })
    expect(code).toBe(1)
    expect(errors.join()).toMatch(/Invalid --host/)
  })
})
