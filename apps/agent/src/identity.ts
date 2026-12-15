import { randomBytes, randomUUID } from 'node:crypto'
import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { DEFAULT_PORT } from '@stream-deck/shared'

export type Identity = { agentId: string; token: string; port: number }

export type ConfigDirContext = {
  platform: NodeJS.Platform
  env: NodeJS.ProcessEnv
  home: string
}

export type IdentityOptions = { dir?: string }

const APP_DIR_NAME = 'stream-deck-agent'
const CONFIG_FILE = 'config.json'

export const configDir = ({ platform, env, home }: ConfigDirContext): string => {
  if (platform === 'darwin')
    return path.posix.join(home, 'Library', 'Application Support', APP_DIR_NAME)
  if (platform === 'win32') {
    return path.win32.join(env.APPDATA ?? path.win32.join(home, 'AppData', 'Roaming'), APP_DIR_NAME)
  }
  return path.posix.join(env.XDG_CONFIG_HOME ?? path.posix.join(home, '.config'), APP_DIR_NAME)
}

export const defaultConfigDir = (): string =>
  configDir({ platform: process.platform, env: process.env, home: homedir() })

const isValidPort = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 65535

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0

const isIdentity = (value: unknown): value is Identity => {
  if (typeof value !== 'object' || value === null) return false
  const { agentId, token, port } = value as Record<string, unknown>
  return isNonEmptyString(agentId) && isNonEmptyString(token) && isValidPort(port)
}

const readIdentity = async (file: string): Promise<Identity | null> => {
  try {
    const parsed: unknown = JSON.parse(await readFile(file, 'utf8'))
    if (!isIdentity(parsed)) return null
    const { agentId, token, port } = parsed
    return { agentId, token, port }
  } catch {
    return null
  }
}

const createIdentity = (): Identity => ({
  agentId: randomUUID(),
  token: randomBytes(32).toString('base64url'),
  port: DEFAULT_PORT,
})

const writeIdentity = async (dir: string, file: string, identity: Identity): Promise<void> => {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  await writeFile(file, `${JSON.stringify(identity, null, 2)}\n`, { mode: 0o600 })
  await chmod(file, 0o600)
}

export const loadOrCreateIdentity = async ({
  dir = defaultConfigDir(),
}: IdentityOptions = {}): Promise<Identity> => {
  const file = path.join(dir, CONFIG_FILE)
  const existing = await readIdentity(file)
  if (existing) return existing
  const identity = createIdentity()
  await writeIdentity(dir, file, identity)
  return identity
}
