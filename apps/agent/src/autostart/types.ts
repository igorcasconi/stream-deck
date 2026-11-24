export type ExecFile = (file: string, args: readonly string[]) => Promise<unknown>

/** What the autostart entry runs: `<nodePath> <scriptPath> start`. Both absolute. */
export type AutostartTarget = { nodePath: string; scriptPath: string }

export type Autostart = {
  install: (target: AutostartTarget) => Promise<void>
  uninstall: () => Promise<void>
}
