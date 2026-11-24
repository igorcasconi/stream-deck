import { describe, expect, it, vi } from 'vitest'
import { platformAutostart } from '../../src/autostart'
import { runInstall } from '../../src/commands/install'
import { runUninstall } from '../../src/commands/uninstall'

const target = { nodePath: '/usr/local/bin/node', scriptPath: '/opt/agent/dist/agent.js' }

const setup = () => {
  const autostart = {
    install: vi.fn().mockResolvedValue(undefined),
    uninstall: vi.fn().mockResolvedValue(undefined),
  }
  const logs: string[] = []
  const errors: string[] = []
  const io = { log: (m: string) => logs.push(m), logError: (m: string) => errors.push(m) }
  return { autostart, logs, errors, io }
}

describe('install / uninstall commands', () => {
  it('install registers the current node + script and explains how to re-show the QR', async () => {
    const { autostart, logs, io } = setup()

    await expect(runInstall({ autostart, target, ...io })).resolves.toBe(0)

    expect(autostart.install.mock.calls).toEqual([[target]])
    expect(logs.join('\n')).toContain('/usr/local/bin/node /opt/agent/dist/agent.js pair')
  })

  it('uninstall removes the autostart entry', async () => {
    const { autostart, logs, io } = setup()

    await expect(runUninstall({ autostart, ...io })).resolves.toBe(0)

    expect(autostart.uninstall).toHaveBeenCalledOnce()
    expect(logs.join()).toMatch(/removed/)
  })

  it('reports a failing launchctl/reg call and exits 1', async () => {
    const { autostart, errors, io } = setup()
    autostart.install.mockRejectedValue(new Error('Bootstrap failed: 5: Input/output error'))

    await expect(runInstall({ autostart, target, ...io })).resolves.toBe(1)

    expect(errors).toEqual(['Bootstrap failed: 5: Input/output error'])
  })

  it('exits 1 on an unsupported platform', async () => {
    const { errors, io } = setup()

    await expect(runUninstall({ platform: 'linux', ...io })).resolves.toBe(1)

    expect(errors.join()).toMatch(/Unsupported platform: linux/)
    expect(() => platformAutostart('darwin')).not.toThrow()
  })
})
