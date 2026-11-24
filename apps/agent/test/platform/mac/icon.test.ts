import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ICON_SCRIPT, iconMac } from '../../../src/platform/mac/icon'

const PNG = Buffer.from('fake-png-bytes').toString('base64')

describe('iconMac', () => {
  let cacheDir: string

  beforeEach(async () => {
    cacheDir = await mkdtemp(path.join(tmpdir(), 'icons-'))
  })

  afterEach(async () => {
    await rm(cacheDir, { recursive: true, force: true })
  })

  it('runs the JXA script with the bundle id as an argument and returns base64 PNG', async () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: `${PNG}\n` })

    await expect(iconMac('com.apple.Safari', { execFile, cacheDir })).resolves.toBe(PNG)

    expect(execFile.mock.calls).toEqual([
      ['osascript', ['-l', 'JavaScript', '-e', ICON_SCRIPT, 'com.apple.Safari']],
    ])
  })

  it('serves later requests from the disk cache', async () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: PNG })
    await iconMac('com.apple.Safari', { execFile, cacheDir })

    await expect(iconMac('com.apple.Safari', { execFile, cacheDir })).resolves.toBe(PNG)

    expect(execFile).toHaveBeenCalledOnce()
    await expect(readdir(cacheDir)).resolves.toEqual(['com.apple.Safari.png'])
  })

  it('returns null (and caches nothing) for unknown apps or osascript failures', async () => {
    const empty = vi.fn().mockResolvedValue({ stdout: '\n' })
    const failing = vi.fn().mockRejectedValue(new Error('execution error'))

    await expect(iconMac('com.example.Missing', { execFile: empty, cacheDir })).resolves.toBeNull()
    await expect(iconMac('com.apple.Safari', { execFile: failing, cacheDir })).resolves.toBeNull()
    await expect(readdir(cacheDir)).resolves.toEqual([])
  })

  it.runIf(process.platform === 'darwin')(
    'extracts a real 128px PNG for a system app',
    async () => {
      const png = await iconMac('com.apple.calculator', { cacheDir })

      const bytes = Buffer.from(png ?? '', 'base64')
      expect(bytes.subarray(1, 4).toString()).toBe('PNG')
      expect(bytes.readUInt32BE(16)).toBe(128)
    },
  )
})
