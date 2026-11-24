import { execFile as execFileCb } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { configDir } from '../identity'
import type { AutostartTarget, ExecFile } from './types'

export const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
export const RUN_VALUE_NAME = 'StreamDeckAgent'
/** Windows caps Run entries at 260 characters. */
export const MAX_RUN_COMMAND = 260
const LAUNCHER_FILE = 'launch.vbs'

export type WinAutostartDeps = {
  /** Where the launcher script lives (default: the agent config dir). */
  dir?: string
  execFile?: ExecFile
}

// A plain `node` entry in Run would open a console window at logon. wscript runs the
// launcher without a window, and `Run …, 0` starts node hidden. Chosen over
// `conhost --headless`, which is undocumented and missing on older Windows 10 builds.
export const launcherScript = ({ nodePath, scriptPath }: AutostartTarget): string => {
  const command = `""${nodePath}"" ""${scriptPath}"" start`
  return `CreateObject("WScript.Shell").Run "${command}", 0, False\r\n`
}

export const runCommand = (launcherPath: string): string => `wscript.exe "${launcherPath}"`

const resolveDeps = ({
  dir = configDir({ platform: 'win32', env: process.env, home: homedir() }),
  execFile = promisify(execFileCb),
}: WinAutostartDeps) => ({ launcherPath: path.join(dir, LAUNCHER_FILE), dir, execFile })

/** Registers the HKCU Run entry (no admin needed) and starts the agent now. */
export const installWin = async (target: AutostartTarget, deps: WinAutostartDeps = {}) => {
  const { launcherPath, dir, execFile } = resolveDeps(deps)
  const command = runCommand(launcherPath)
  if (command.length > MAX_RUN_COMMAND) {
    throw new Error(`Autostart command is longer than ${MAX_RUN_COMMAND} characters: ${command}`)
  }
  await mkdir(dir, { recursive: true })
  await writeFile(launcherPath, launcherScript(target))
  await execFile('reg', ['add', RUN_KEY, '/v', RUN_VALUE_NAME, '/t', 'REG_SZ', '/d', command, '/f'])
  await execFile('wscript.exe', [launcherPath])
}

// Doesn't stop a running agent: end it in Task Manager (node.exe) or log off.
export const uninstallWin = async (deps: WinAutostartDeps = {}) => {
  const { launcherPath, execFile } = resolveDeps(deps)
  // `reg delete` fails when the value is already gone; that's the state we want
  await execFile('reg', ['delete', RUN_KEY, '/v', RUN_VALUE_NAME, '/f']).catch(() => undefined)
  await rm(launcherPath, { force: true })
}
