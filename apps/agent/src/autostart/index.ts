import { installMac, uninstallMac } from './mac'
import type { Autostart } from './types'
import { installWin, uninstallWin } from './win'

export type { Autostart, AutostartTarget } from './types'

const macAutostart: Autostart = { install: (t) => installMac(t), uninstall: () => uninstallMac() }
const winAutostart: Autostart = { install: (t) => installWin(t), uninstall: () => uninstallWin() }

export const platformAutostart = (platform: NodeJS.Platform): Autostart => {
  if (platform === 'darwin') return macAutostart
  if (platform === 'win32') return winAutostart
  throw new Error(`Unsupported platform: ${platform}. Only macOS and Windows are supported.`)
}
