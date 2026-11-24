import { execFile as execFileCb } from 'node:child_process'
import { readdir as fsReaddir } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { createLimiter, type AppEntry } from '@stream-deck/shared'

export type ListMacAppsDeps = {
  readdir: (dir: string) => Promise<string[]>
  execFile: (file: string, args: readonly string[]) => Promise<{ stdout: string }>
  home: string
}

const PLUTIL_CONCURRENCY = 8
const APP_EXT = '.app'

const defaultDeps = (): ListMacAppsDeps => ({
  readdir: (dir) => fsReaddir(dir),
  execFile: promisify(execFileCb),
  home: homedir(),
})

export const macAppDirs = (home: string): string[] => [
  '/Applications',
  '/Applications/Utilities',
  '/System/Applications',
  '/System/Applications/Utilities',
  path.posix.join(home, 'Applications'),
]

const isApp = (name: string): boolean => name.endsWith(APP_EXT)

const isMissingDir = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException | undefined)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

const listVisible = async (readdir: ListMacAppsDeps['readdir'], dir: string): Promise<string[]> => {
  try {
    return (await readdir(dir)).filter((name) => !name.startsWith('.'))
  } catch (error) {
    if (isMissingDir(error)) return []
    throw error
  }
}

// `.app` bundles directly in `dir`, plus those inside non-bundle subfolders one level down
const findBundles = async (readdir: ListMacAppsDeps['readdir'], dir: string): Promise<string[]> => {
  const names = await listVisible(readdir, dir)
  const nested = await Promise.all(
    names
      .filter((name) => !isApp(name))
      .map(async (name) => {
        const sub = path.posix.join(dir, name)
        return (await listVisible(readdir, sub))
          .filter(isApp)
          .map((child) => path.posix.join(sub, child))
      }),
  )
  return [...names.filter(isApp).map((name) => path.posix.join(dir, name)), ...nested.flat()]
}

const PLIST_KEYS = ['CFBundleIdentifier', 'CFBundleDisplayName', 'CFBundleName'] as const
type PlistInfo = Partial<Record<(typeof PLIST_KEYS)[number], unknown>>

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim() : undefined

// One plutil per app. Plists holding <data>/<date> can't be converted to JSON → undefined
const readPlistJson = async (
  execFile: ListMacAppsDeps['execFile'],
  plist: string,
): Promise<PlistInfo | undefined> => {
  try {
    const { stdout } = await execFile('plutil', ['-convert', 'json', '-o', '-', plist])
    return JSON.parse(stdout) as PlistInfo
  } catch {
    return undefined
  }
}

// plutil exits non-zero when the key is missing → absent
const readPlistKey = async (
  execFile: ListMacAppsDeps['execFile'],
  plist: string,
  key: string,
): Promise<string | undefined> => {
  try {
    const { stdout } = await execFile('plutil', ['-extract', key, 'raw', '-o', '-', plist])
    return stdout
  } catch {
    return undefined
  }
}

const readPlistKeys = async (
  execFile: ListMacAppsDeps['execFile'],
  plist: string,
): Promise<PlistInfo> =>
  Object.fromEntries(
    await Promise.all(
      PLIST_KEYS.map(async (key) => [key, await readPlistKey(execFile, plist, key)]),
    ),
  )

const readApp = async (
  execFile: ListMacAppsDeps['execFile'],
  bundle: string,
): Promise<AppEntry | undefined> => {
  const plist = path.posix.join(bundle, 'Contents', 'Info.plist')
  const info = (await readPlistJson(execFile, plist)) ?? (await readPlistKeys(execFile, plist))
  const id = text(info.CFBundleIdentifier)
  if (!id) return undefined
  const name =
    text(info.CFBundleDisplayName) ??
    text(info.CFBundleName) ??
    path.posix.basename(bundle, APP_EXT)
  return { id, name }
}

// First occurrence wins (dir order)
const dedupById = (apps: readonly AppEntry[]): AppEntry[] =>
  apps.filter((app, index) => apps.findIndex(({ id }) => id === app.id) === index)

export const listMacApps = async (deps: ListMacAppsDeps = defaultDeps()): Promise<AppEntry[]> => {
  const { readdir, execFile, home } = deps
  const bundles = (
    await Promise.all(macAppDirs(home).map((dir) => findBundles(readdir, dir)))
  ).flat()
  const unique = [...new Set(bundles)]
  const limit = createLimiter(PLUTIL_CONCURRENCY)
  const apps = await Promise.all(unique.map((bundle) => limit(() => readApp(execFile, bundle))))
  const found = apps.filter((app): app is AppEntry => app !== undefined)
  return dedupById(found).sort((a, b) => a.name.localeCompare(b.name))
}
