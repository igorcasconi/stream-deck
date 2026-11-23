import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'

export type LaunchResult = { ok: true } | { ok: false; error: 'launch_failed' }

export type ExecFile = (file: string, args: readonly string[]) => Promise<unknown>

const defaultExecFile: ExecFile = promisify(execFileCb)

// `open -b` launches the app, or focuses it when already running
export const launchMac = async (
  bundleId: string,
  execFile: ExecFile = defaultExecFile,
): Promise<LaunchResult> => {
  try {
    await execFile('open', ['-b', bundleId])
    return { ok: true }
  } catch {
    return { ok: false, error: 'launch_failed' }
  }
}
