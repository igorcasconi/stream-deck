import { describe, expect, it, vi } from 'vitest'
import { listMacApps, type ListMacAppsDeps } from '../../../src/platform/mac/list-apps'

type Plist = Partial<
  Record<'CFBundleIdentifier' | 'CFBundleDisplayName' | 'CFBundleName', string>
> & {
  /** Simulates an Info.plist with <data>/<date>, which `plutil -convert json` rejects. */
  jsonFails?: boolean
}

const HOME = '/Users/test'

const enoent = (dir: string): NodeJS.ErrnoException =>
  Object.assign(new Error(`ENOENT: ${dir}`), { code: 'ENOENT' })

const makeDeps = (tree: Record<string, string[]>, plists: Record<string, Plist>) => {
  const readdir = vi.fn<ListMacAppsDeps['readdir']>(async (dir) => {
    const entries = tree[dir]
    if (!entries) throw enoent(dir)
    return entries
  })
  const bundleOf = (plist = '') => plist.replace(/\/Contents\/Info\.plist$/, '')
  const execFile = vi.fn<ListMacAppsDeps['execFile']>(async (_file, args) => {
    if (args[0] === '-convert') {
      const { jsonFails, ...info } = plists[bundleOf(args[4])] ?? {}
      if (jsonFails) throw new Error('invalid object in plist for destination format')
      return { stdout: JSON.stringify(info) }
    }
    const [, key = '', , , , plist = ''] = args
    const value = plists[bundleOf(plist)]?.[key as keyof Plist]
    if (value === undefined) throw new Error(`Could not extract value for ${key}`)
    return { stdout: `${value}\n` }
  })
  return { readdir, execFile, home: HOME }
}

describe('listMacApps', () => {
  it('lists apps from top-level and nested folders, sorted by name', async () => {
    const deps = makeDeps(
      {
        '/Applications': ['Safari.app', 'Vendor', '.DS_Store'],
        '/Applications/Vendor': ['Tool.app', 'readme.txt'],
        '/System/Applications': ['Calculator.app'],
      },
      {
        '/Applications/Safari.app': {
          CFBundleIdentifier: 'com.apple.Safari',
          CFBundleName: 'Safari',
        },
        '/Applications/Vendor/Tool.app': {
          CFBundleIdentifier: 'com.vendor.tool',
          CFBundleName: 'Tool',
        },
        '/System/Applications/Calculator.app': {
          CFBundleIdentifier: 'com.apple.calculator',
          CFBundleName: 'Calculator',
        },
      },
    )
    expect(await listMacApps(deps)).toEqual([
      { id: 'com.apple.calculator', name: 'Calculator' },
      { id: 'com.apple.Safari', name: 'Safari' },
      { id: 'com.vendor.tool', name: 'Tool' },
    ])
    expect(deps.readdir).not.toHaveBeenCalledWith('/Applications/Safari.app')
  })

  it('ignores apps without bundle id and tolerates missing dirs', async () => {
    const deps = makeDeps(
      { [`${HOME}/Applications`]: ['NoId.app', 'Ok.app'] },
      {
        [`${HOME}/Applications/NoId.app`]: { CFBundleName: 'NoId' },
        [`${HOME}/Applications/Ok.app`]: { CFBundleIdentifier: 'com.ok', CFBundleName: 'Ok' },
      },
    )
    expect(await listMacApps(deps)).toEqual([{ id: 'com.ok', name: 'Ok' }])
  })

  it('removes duplicate bundle ids keeping the first by dir order', async () => {
    const deps = makeDeps(
      {
        '/Applications': ['Utilities', 'Dup.app'],
        '/Applications/Utilities': ['Terminal.app'],
        [`${HOME}/Applications`]: ['Dup Copy.app'],
      },
      {
        '/Applications/Utilities/Terminal.app': {
          CFBundleIdentifier: 'com.apple.Terminal',
          CFBundleName: 'Terminal',
        },
        '/Applications/Dup.app': { CFBundleIdentifier: 'com.dup', CFBundleName: 'Dup' },
        [`${HOME}/Applications/Dup Copy.app`]: {
          CFBundleIdentifier: 'com.dup',
          CFBundleName: 'Dup Copy',
        },
      },
    )
    expect(await listMacApps(deps)).toEqual([
      { id: 'com.dup', name: 'Dup' },
      { id: 'com.apple.Terminal', name: 'Terminal' },
    ])
  })

  it('falls back display name → bundle name → file name', async () => {
    const deps = makeDeps(
      { '/Applications': ['A.app', 'B.app', 'C File.app'] },
      {
        '/Applications/A.app': {
          CFBundleIdentifier: 'a',
          CFBundleDisplayName: 'Alpha Display',
          CFBundleName: 'AlphaName',
        },
        '/Applications/B.app': { CFBundleIdentifier: 'b', CFBundleName: 'Beta Name' },
        '/Applications/C File.app': { CFBundleIdentifier: 'c' },
      },
    )
    expect(await listMacApps(deps)).toEqual([
      { id: 'a', name: 'Alpha Display' },
      { id: 'b', name: 'Beta Name' },
      { id: 'c', name: 'C File' },
    ])
  })

  it('calls plutil with exact args (no shell)', async () => {
    const deps = makeDeps(
      { '/Applications': ['Safari.app'] },
      { '/Applications/Safari.app': { CFBundleIdentifier: 'com.apple.Safari' } },
    )
    await listMacApps(deps)
    const plist = '/Applications/Safari.app/Contents/Info.plist'
    expect(deps.execFile.mock.calls).toEqual([['plutil', ['-convert', 'json', '-o', '-', plist]]])
  })

  it('falls back to per-key plutil -extract when the plist cannot become JSON', async () => {
    const deps = makeDeps(
      { '/System/Applications': ['Stocks.app'] },
      {
        '/System/Applications/Stocks.app': {
          CFBundleIdentifier: 'com.apple.stocks',
          CFBundleName: 'Stocks',
          jsonFails: true,
        },
      },
    )
    await expect(listMacApps(deps)).resolves.toEqual([{ id: 'com.apple.stocks', name: 'Stocks' }])
    const plist = '/System/Applications/Stocks.app/Contents/Info.plist'
    expect(deps.execFile.mock.calls).toEqual(
      expect.arrayContaining(
        ['CFBundleIdentifier', 'CFBundleDisplayName', 'CFBundleName'].map((key) => [
          'plutil',
          ['-extract', key, 'raw', '-o', '-', plist],
        ]),
      ),
    )
    expect(deps.execFile).toHaveBeenCalledTimes(4)
  })

  it('rethrows unexpected readdir errors', async () => {
    const deps = makeDeps({}, {})
    deps.readdir.mockRejectedValueOnce(Object.assign(new Error('EACCES'), { code: 'EACCES' }))
    await expect(listMacApps(deps)).rejects.toThrow('EACCES')
  })
})
