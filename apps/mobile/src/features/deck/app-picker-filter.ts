import type { AppEntry } from '@stream-deck/shared'

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Case- and accent-insensitive substring match on the app name. */
export const filterApps = (apps: readonly AppEntry[], query: string): readonly AppEntry[] => {
  const needle = normalize(query.trim())
  if (!needle) return apps
  return apps.filter((app) => normalize(app.name).includes(needle))
}
