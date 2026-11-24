import { execFile as execFileCb } from 'node:child_process'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { agentLogPath, installMac, launchAgentPath, uninstallMac } from '../../src/autostart/mac'

const target = { nodePath: '/opt/node & co/bin/node', scriptPath: '/Users/me/agent/dist/agent.js' }

describe('mac autostart', () => {
  let home: string

  beforeEach(async () => {
    home = await mkdtemp(path.join(tmpdir(), 'autostart-mac-'))
  })

  afterEach(async () => {
    await rm(home, { recursive: true, force: true })
  })

  const setup = () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: '', stderr: '' })
    return { execFile, deps: { home, uid: 501, execFile } }
  }

  it('writes a LaunchAgent plist that runs `node agent.js start` at login, kept alive', async () => {
    const { deps } = setup()

    await installMac(target, deps)

    const plist = await readFile(launchAgentPath(home), 'utf8')
    expect(plist).toContain('<string>tech.streamdeck.agent</string>')
    expect(plist).toContain(
      [
        '<string>/opt/node &amp; co/bin/node</string>',
        '    <string>/Users/me/agent/dist/agent.js</string>',
        '    <string>start</string>',
      ].join('\n'),
    )
    expect(plist).toMatch(/<key>RunAtLoad<\/key>\s*<true\/>/)
    expect(plist).toMatch(/<key>KeepAlive<\/key>\s*<true\/>/)
    expect(plist).toContain(`<string>${agentLogPath(home)}</string>`)
  })

  it.runIf(process.platform === 'darwin')('generates a plist that plutil accepts', async () => {
    const { deps } = setup()
    await installMac(target, deps)

    await expect(
      promisify(execFileCb)('plutil', ['-lint', launchAgentPath(home)]),
    ).resolves.toBeDefined()
  })

  it('reloads the agent: bootout (errors ignored) then bootstrap in the gui domain', async () => {
    const { execFile, deps } = setup()
    execFile.mockRejectedValueOnce(new Error('Boot-out failed: 3: No such process'))

    await installMac(target, deps)

    expect(execFile.mock.calls).toEqual([
      ['launchctl', ['bootout', 'gui/501/tech.streamdeck.agent']],
      ['launchctl', ['bootstrap', 'gui/501', launchAgentPath(home)]],
    ])
  })

  it('uninstall boots the agent out and removes the plist', async () => {
    const { execFile, deps } = setup()
    await installMac(target, deps)
    execFile.mockClear()

    await uninstallMac(deps)

    expect(execFile.mock.calls).toEqual([
      ['launchctl', ['bootout', 'gui/501/tech.streamdeck.agent']],
    ])
    await expect(stat(launchAgentPath(home))).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('uninstall succeeds when nothing is installed', async () => {
    const { execFile, deps } = setup()
    execFile.mockRejectedValue(new Error('not loaded'))

    await expect(uninstallMac(deps)).resolves.toBeUndefined()
  })
})
