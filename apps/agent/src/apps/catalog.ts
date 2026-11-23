import type { AppEntry } from '@stream-deck/shared'

export const CATALOG_TTL_MS = 60_000

export type Catalog = {
  list: () => Promise<AppEntry[]>
  get: (id: string) => AppEntry | undefined
}

type Snapshot = { apps: AppEntry[]; at: number }

export const createCatalog = (
  listApps: () => Promise<AppEntry[]>,
  ttlMs = CATALOG_TTL_MS,
): Catalog => {
  let snapshot: Snapshot | undefined
  // Concurrent callers share one in-flight scan
  let pending: Promise<AppEntry[]> | undefined

  const isFresh = (current: Snapshot | undefined): current is Snapshot =>
    current !== undefined && Date.now() - current.at < ttlMs

  const refresh = async (): Promise<AppEntry[]> => {
    try {
      const apps = await listApps()
      snapshot = { apps, at: Date.now() }
      return apps
    } finally {
      pending = undefined
    }
  }

  return {
    list: () => {
      if (isFresh(snapshot)) return Promise.resolve(snapshot.apps)
      pending ??= refresh()
      return pending
    },
    get: (id) => snapshot?.apps.find((app) => app.id === id),
  }
}
