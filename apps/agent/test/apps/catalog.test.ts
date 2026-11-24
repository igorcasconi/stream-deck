import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CATALOG_TTL_MS, createCatalog } from '../../src/apps/catalog'

const safari = { id: 'com.apple.Safari', name: 'Safari' }
const notes = { id: 'com.apple.Notes', name: 'Notes' }

describe('createCatalog', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('caches the list for the TTL', async () => {
    const listApps = vi.fn().mockResolvedValue([safari])
    const catalog = createCatalog(listApps)

    await catalog.list()
    vi.advanceTimersByTime(CATALOG_TTL_MS - 1)
    await catalog.list()

    expect(listApps).toHaveBeenCalledOnce()
  })

  it('after the TTL serves the stale list at once and rescans in the background', async () => {
    const listApps = vi.fn().mockResolvedValueOnce([safari]).mockResolvedValueOnce([safari, notes])
    const catalog = createCatalog(listApps)

    await catalog.list()
    vi.advanceTimersByTime(CATALOG_TTL_MS)

    await expect(catalog.list()).resolves.toEqual([safari])
    expect(listApps).toHaveBeenCalledTimes(2)
    await expect(catalog.list()).resolves.toEqual([safari, notes])
    expect(listApps).toHaveBeenCalledTimes(2)
  })

  it('keeps serving the stale list when a background rescan fails', async () => {
    const listApps = vi
      .fn()
      .mockResolvedValueOnce([safari])
      .mockRejectedValueOnce(new Error('plutil died'))
      .mockResolvedValueOnce([safari, notes])
    const catalog = createCatalog(listApps)

    await catalog.list()
    vi.advanceTimersByTime(CATALOG_TTL_MS)

    await expect(catalog.list()).resolves.toEqual([safari])
    await expect(catalog.find(safari.id)).resolves.toEqual(safari)
    await vi.waitFor(() => expect(listApps).toHaveBeenCalledTimes(3))
    await expect(catalog.list()).resolves.toEqual([safari, notes])
  })

  it('shares one scan between concurrent callers', async () => {
    const listApps = vi.fn().mockResolvedValue([safari])
    const catalog = createCatalog(listApps)

    await Promise.all([catalog.list(), catalog.list()])

    expect(listApps).toHaveBeenCalledOnce()
  })

  it('get finds listed apps and returns undefined for unknown ids', async () => {
    const catalog = createCatalog(vi.fn().mockResolvedValue([safari]))

    expect(catalog.get(safari.id)).toBeUndefined()
    await catalog.list()

    expect(catalog.get(safari.id)).toEqual(safari)
    expect(catalog.get('com.example.Missing')).toBeUndefined()
  })

  it('retries on the next call when a scan fails', async () => {
    const listApps = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue([safari])
    const catalog = createCatalog(listApps)

    await expect(catalog.list()).rejects.toThrow('boom')
    await expect(catalog.list()).resolves.toEqual([safari])
  })

  it('find loads the catalog on demand before looking an id up', async () => {
    const listApps = vi.fn().mockResolvedValue([safari])
    const catalog = createCatalog(listApps)

    await expect(catalog.find(safari.id)).resolves.toEqual(safari)
    await expect(catalog.find('com.example.Missing')).resolves.toBeUndefined()
    expect(listApps).toHaveBeenCalledOnce()
  })
})
