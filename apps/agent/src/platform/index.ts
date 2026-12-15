import { homedir } from 'node:os'
import path from 'node:path'
import type { AppEntry } from '@stream-deck/shared'
import type { VolumeApi } from '../audio/volume-api'
import { resolveMediaControl } from '../media/media-control-bin'
import { iconMac } from './mac/icon'
import { launchMac, type LaunchResult } from './mac/launch'
import { listMacApps } from './mac/list-apps'
import { createMacVolume } from './mac/volume'

export type PlatformApps = {
  listApps: () => Promise<AppEntry[]>
  launch: (id: string) => Promise<LaunchResult>
  icon: (id: string) => Promise<string | null>
}

const macApps: PlatformApps = {
  listApps: () => listMacApps(),
  launch: (id) => launchMac(id),
  icon: (id) => iconMac(id),
}

// Windows list/launch land in T13/T15 (blocked on the T6 spike)
const windowsPending = (): never => {
  throw new Error('Windows app support is not implemented yet')
}

// Windows icons land in T41: the app falls back to its generic icon meanwhile
const windowsApps: PlatformApps = {
  listApps: windowsPending,
  launch: windowsPending,
  icon: async () => null,
}

export const platformApps = (platform: NodeJS.Platform): PlatformApps => {
  if (platform === 'darwin') return macApps
  if (platform === 'win32') return windowsApps
  throw new Error(`Unsupported platform: ${platform}`)
}

export type PlatformControls = {
  volume: VolumeApi | null
  /** `media-control` path (Homebrew), or null when not installed / not macOS. */
  mediaBin: string | null
  /** Claude Code transcripts folder, or null where usage is not shown (Windows: deferred). */
  claudeProjects: string | null
}

// Windows volume/media control is deferred: handlers answer `error` meanwhile
export const platformControls = async (platform: NodeJS.Platform): Promise<PlatformControls> => {
  if (platform !== 'darwin') return { volume: null, mediaBin: null, claudeProjects: null }
  return {
    volume: createMacVolume(),
    mediaBin: await resolveMediaControl(),
    claudeProjects: path.join(homedir(), '.claude', 'projects'),
  }
}
