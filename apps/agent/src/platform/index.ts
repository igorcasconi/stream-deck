import type { AppEntry } from '@stream-deck/shared'
import { launchMac, type LaunchResult } from './mac/launch'
import { listMacApps } from './mac/list-apps'

export type PlatformApps = {
  listApps: () => Promise<AppEntry[]>
  launch: (id: string) => Promise<LaunchResult>
}

const macApps: PlatformApps = { listApps: () => listMacApps(), launch: (id) => launchMac(id) }

// Windows list/launch land in T13/T15 (blocked on the T6 spike)
const windowsPending = (): never => {
  throw new Error('Windows app support is not implemented yet')
}

const windowsApps: PlatformApps = { listApps: windowsPending, launch: windowsPending }

export const platformApps = (platform: NodeJS.Platform): PlatformApps => {
  if (platform === 'darwin') return macApps
  if (platform === 'win32') return windowsApps
  throw new Error(`Unsupported platform: ${platform}`)
}
