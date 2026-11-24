import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import path from 'node:path'

// The LaunchAgent runs with a minimal PATH, so Homebrew's prefixes are checked explicitly
const HOMEBREW_BINS = ['/opt/homebrew/bin/media-control', '/usr/local/bin/media-control']

const isExecutable = async (file: string) => {
  try {
    await access(file, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/** Absolute path of `media-control` (Homebrew), or null when it is not installed. */
export const resolveMediaControl = async (
  envPath: string = process.env.PATH ?? '',
  exists: (file: string) => Promise<boolean> = isExecutable,
): Promise<string | null> => {
  const candidates = [
    ...HOMEBREW_BINS,
    ...envPath
      .split(path.delimiter)
      .filter(Boolean)
      .map((dir) => path.join(dir, 'media-control')),
  ]
  for (const file of candidates) if (await exists(file)) return file
  return null
}
