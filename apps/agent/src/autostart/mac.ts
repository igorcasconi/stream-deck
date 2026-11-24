import { execFile as execFileCb } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir, userInfo } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { AutostartTarget, ExecFile } from './types'

export const LAUNCH_AGENT_LABEL = 'tech.streamdeck.agent'

export type MacAutostartDeps = {
  home?: string
  uid?: number
  execFile?: ExecFile
}

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const string = (value: string) => `<string>${escapeXml(value)}</string>`

export const launchAgentPath = (home: string): string =>
  path.join(home, 'Library', 'LaunchAgents', `${LAUNCH_AGENT_LABEL}.plist`)

export const agentLogPath = (home: string): string =>
  path.join(home, 'Library', 'Logs', 'stream-deck-agent.log')

export const launchAgentPlist = ({ nodePath, scriptPath }: AutostartTarget, logPath: string) =>
  `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  ${string(LAUNCH_AGENT_LABEL)}
  <key>ProgramArguments</key>
  <array>
    ${string(nodePath)}
    ${string(scriptPath)}
    ${string('start')}
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>StandardOutPath</key>
  ${string(logPath)}
  <key>StandardErrorPath</key>
  ${string(logPath)}
</dict>
</plist>
`

const resolveDeps = ({
  home = homedir(),
  uid = userInfo().uid,
  execFile = promisify(execFileCb),
}: MacAutostartDeps) => ({ home, domain: `gui/${uid}`, execFile })

// `bootout` fails when the agent isn't loaded; that's the state we want anyway
const bootout = (execFile: ExecFile, domain: string) =>
  execFile('launchctl', ['bootout', `${domain}/${LAUNCH_AGENT_LABEL}`]).catch(() => undefined)

/** Writes the LaunchAgent and loads it now (RunAtLoad starts the agent immediately). */
export const installMac = async (target: AutostartTarget, deps: MacAutostartDeps = {}) => {
  const { home, domain, execFile } = resolveDeps(deps)
  const plistPath = launchAgentPath(home)
  await mkdir(path.dirname(plistPath), { recursive: true })
  await mkdir(path.dirname(agentLogPath(home)), { recursive: true })
  await writeFile(plistPath, launchAgentPlist(target, agentLogPath(home)))
  await bootout(execFile, domain)
  await execFile('launchctl', ['bootstrap', domain, plistPath])
}

export const uninstallMac = async (deps: MacAutostartDeps = {}) => {
  const { home, domain, execFile } = resolveDeps(deps)
  await bootout(execFile, domain)
  await rm(launchAgentPath(home), { force: true })
}
