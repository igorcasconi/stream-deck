import { execFile as execFileCb } from 'node:child_process'
import { readdir as fsReaddir } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { AppEntry } from '@stream-deck/shared'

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

// plutil exits non-zero when the key is missing → absent
const readPlistKey = async (
  execFile: ListMacAppsDeps['execFile'],
  plist: string,
  key: string,
): Promise<string | undefined> => {
  try {
    const { stdout } = await execFile('plutil', ['-extract', key, 'raw', '-o', '-', plist])
    return stdout.trim() || undefined
  } catch {
    return undefined
  }
}

const readApp = async (
  execFile: ListMacAppsDeps['execFile'],
  bundle: string,
): Promise<AppEntry | undefined> => {
  const plist = path.posix.join(bundle, 'Contents', 'Info.plist')
  const [id, displayName, bundleName] = await Promise.all(
    ['CFBundleIdentifier', 'CFBundleDisplayName', 'CFBundleName'].map((key) =>
      readPlistKey(execFile, plist, key),
    ),
  )
  if (!id) return undefined
  return { id, name: displayName ?? bundleName ?? path.posix.basename(bundle, APP_EXT) }
}

const mapInBatches = async <T, R>(
  items: readonly T[],
  size: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> => {
  const batches = Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  )
  return batches.reduce<Promise<R[]>>(
    async (done, batch) => [...(await done), ...(await Promise.all(batch.map(fn)))],
    Promise.resolve([]),
  )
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
  const apps = await mapInBatches(unique, PLUTIL_CONCURRENCY, (bundle) => readApp(execFile, bundle))
  const found = apps.filter((app): app is AppEntry => app !== undefined)
  return dedupById(found).sort((a, b) => a.name.localeCompare(b.name))
}
