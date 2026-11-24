import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installWin, MAX_RUN_COMMAND, runCommand, uninstallWin } from '../../src/autostart/win'

const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const target = {
  nodePath: 'C:\\Program Files\\nodejs\\node.exe',
  scriptPath: 'C:\\Users\\Me\\stream deck\\dist\\agent.js',
}

describe('windows autostart', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'autostart-win-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  const setup = () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: '', stderr: '' })
    return { execFile, deps: { dir, execFile }, launcher: path.join(dir, 'launch.vbs') }
  }

  it('writes a hidden launcher that runs `node agent.js start` with quoted paths', async () => {
    const { deps, launcher } = setup()

    await installWin(target, deps)

    await expect(readFile(launcher, 'utf8')).resolves.toBe(
      'CreateObject("WScript.Shell").Run ' +
        '"""C:\\Program Files\\nodejs\\node.exe"" ""C:\\Users\\Me\\stream deck\\dist\\agent.js"" start", 0, False\r\n',
    )
  })

  it('registers the HKCU Run value and starts the agent now', async () => {
    const { execFile, deps, launcher } = setup()

    await installWin(target, deps)

    expect(execFile.mock.calls).toEqual([
      [
        'reg',
        [
          'add',
          RUN_KEY,
          '/v',
          'StreamDeckAgent',
          '/t',
          'REG_SZ',
          '/d',
          `wscript.exe "${launcher}"`,
          '/f',
        ],
      ],
      ['wscript.exe', [launcher]],
    ])
  })

  it('refuses a Run command over 260 characters', async () => {
    const { execFile } = setup()
    const deepDir = path.join(dir, 'x'.repeat(MAX_RUN_COMMAND))

    await expect(installWin(target, { dir: deepDir, execFile })).rejects.toThrow(/260/)
    expect(execFile).not.toHaveBeenCalled()
    expect(runCommand(path.join(dir, 'launch.vbs')).length).toBeLessThanOrEqual(MAX_RUN_COMMAND)
  })

  it('uninstall deletes the Run value (missing value ignored) and the launcher', async () => {
    const { execFile, deps, launcher } = setup()
    await installWin(target, deps)
    execFile.mockReset().mockRejectedValue(new Error('unable to find the specified registry key'))

    await uninstallWin(deps)

    expect(execFile.mock.calls).toEqual([
      ['reg', ['delete', RUN_KEY, '/v', 'StreamDeckAgent', '/f']],
    ])
    await expect(stat(launcher)).rejects.toMatchObject({ code: 'ENOENT' })
  })
})
