import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { WeeklyUsage } from './compute-usage'

const FILE_NAME = 'claude-weekly.json'

export type WeeklyStore = {
  load: () => Promise<WeeklyUsage | null>
  save: (usage: WeeklyUsage) => Promise<void>
}

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const parseStored = (raw: string): WeeklyUsage | null => {
  try {
    const { utilization, resetsAt, windowStartedAt } = JSON.parse(raw) as Record<string, unknown>
    if (!isFiniteNumber(utilization) || !isFiniteNumber(resetsAt)) return null
    if (windowStartedAt !== null && !isFiniteNumber(windowStartedAt)) return null
    return { utilization, resetsAt, windowStartedAt }
  } catch {
    return null
  }
}

/**
 * Last good weekly usage, so a restarted agent shows it while the OAuth token is expired.
 * Holds only these numbers: the token is never written anywhere.
 */
export const createWeeklyStore = (dir: string): WeeklyStore => {
  const file = path.join(dir, FILE_NAME)
  return {
    load: () => readFile(file, 'utf8').then(parseStored, () => null),
    save: async ({ utilization, resetsAt, windowStartedAt }) => {
      await mkdir(dir, { recursive: true })
      await writeFile(file, JSON.stringify({ utilization, resetsAt, windowStartedAt }), {
        mode: 0o600,
      })
      // A file left by an older run keeps its mode: tighten it too
      await chmod(file, 0o600)
    },
  }
}
