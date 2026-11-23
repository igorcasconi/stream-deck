import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PORT } from '@stream-deck/shared'
import { configDir, loadOrCreateIdentity } from '../src/identity'

describe('loadOrCreateIdentity', () => {
  let root: string
  let dir: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'identity-test-'))
    dir = path.join(root, 'stream-deck-agent')
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('creates config file with uuid, 32-byte base64url token and default port', async () => {
    const identity = await loadOrCreateIdentity({ dir })
    expect(identity.agentId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    )
    expect(Buffer.from(identity.token, 'base64url')).toHaveLength(32)
    expect(identity.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(identity.port).toBe(DEFAULT_PORT)
    expect(JSON.parse(await readFile(path.join(dir, 'config.json'), 'utf8'))).toEqual(identity)
  })

  it('returns the same identity on the second call', async () => {
    const first = await loadOrCreateIdentity({ dir })
    expect(await loadOrCreateIdentity({ dir })).toEqual(first)
  })

  it.skipIf(process.platform === 'win32')('writes file 0600 and dir 0700', async () => {
    await loadOrCreateIdentity({ dir })
    expect((await stat(path.join(dir, 'config.json'))).mode & 0o777).toBe(0o600)
    expect((await stat(dir)).mode & 0o777).toBe(0o700)
  })

  it('regenerates identity when config file is corrupt or invalid', async () => {
    await mkdir(dir, { recursive: true })
    const file = path.join(dir, 'config.json')
    for (const content of ['{not json', JSON.stringify({ agentId: 'x', token: '', port: 0 })]) {
      await writeFile(file, content)
      const identity = await loadOrCreateIdentity({ dir })
      expect(identity.port).toBe(DEFAULT_PORT)
      expect(JSON.parse(await readFile(file, 'utf8'))).toEqual(identity)
    }
  })
})

describe('configDir', () => {
  const home = '/home/u'

  it('picks per-platform config dir', () => {
    expect(configDir({ platform: 'darwin', env: {}, home: '/Users/u' })).toBe(
      '/Users/u/Library/Application Support/stream-deck-agent',
    )
    expect(
      configDir({ platform: 'win32', env: { APPDATA: 'C:\\Users\\u\\AppData\\Roaming' }, home }),
    ).toBe('C:\\Users\\u\\AppData\\Roaming\\stream-deck-agent')
    expect(configDir({ platform: 'linux', env: { XDG_CONFIG_HOME: '/xdg' }, home })).toBe(
      '/xdg/stream-deck-agent',
    )
    expect(configDir({ platform: 'linux', env: {}, home })).toBe(
      '/home/u/.config/stream-deck-agent',
    )
  })
})
