import { runAutostartCommand, type AutostartCommandDeps } from './install'

export const runUninstall = (deps: AutostartCommandDeps = {}): Promise<number> =>
  runAutostartCommand(
    (autostart) => autostart.uninstall(),
    'Autostart removed: the agent will no longer start at login.',
    deps,
  )
