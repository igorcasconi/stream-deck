import type { AppEntry } from '@stream-deck/shared'
import type { VolumeApi } from '../audio/volume-api'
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
}

// Windows volume/media control is deferred: handlers answer `error` meanwhile
export const platformControls = (platform: NodeJS.Platform): PlatformControls => ({
  volume: platform === 'darwin' ? createMacVolume() : null,
})
