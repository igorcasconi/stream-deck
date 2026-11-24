import path from 'node:path'
import { platformAutostart, type Autostart, type AutostartTarget } from '../autostart'

export type AutostartCommandDeps = {
  platform?: NodeJS.Platform
  autostart?: Autostart
  log?: (message: string) => void
  logError?: (message: string) => void
}

export type InstallDeps = AutostartCommandDeps & { target?: AutostartTarget }

// The running bundle re-launches itself: same node binary, same dist/agent.js
const currentTarget = (): AutostartTarget => ({
  nodePath: process.execPath,
  scriptPath: path.resolve(process.argv[1] ?? ''),
})

export const runAutostartCommand = async (
  action: (autostart: Autostart) => Promise<void>,
  success: string,
  {
    platform = process.platform,
    autostart,
    log = console.log,
    logError = console.error,
  }: AutostartCommandDeps,
): Promise<number> => {
  try {
    await action(autostart ?? platformAutostart(platform))
    log(success)
    return 0
  } catch (error) {
    logError((error as Error).message)
    return 1
  }
}

export const runInstall = (deps: InstallDeps = {}): Promise<number> => {
  const { target = currentTarget(), ...rest } = deps
  return runAutostartCommand(
    (autostart) => autostart.install(target),
    [
      'Autostart installed: the agent is now running in the background and starts at every login.',
      'Stop any agent you started by hand (`start`) to free the port.',
      `Show the pairing QR code again with: ${target.nodePath} ${target.scriptPath} pair`,
    ].join('\n'),
    rest,
  )
}
