import { describe, expect, it, vi } from 'vitest'
import { launchMac } from '../../../src/platform/mac/launch'

describe('launchMac', () => {
  it('calls open -b with the bundle id as a separate arg', async () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: '', stderr: '' })

    await launchMac('com.apple.Safari', execFile)

    expect(execFile).toHaveBeenCalledExactlyOnceWith('open', ['-b', 'com.apple.Safari'])
  })

  it('returns ok when open succeeds', async () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: '', stderr: '' })

    await expect(launchMac('com.apple.Safari', execFile)).resolves.toEqual({ ok: true })
  })

  it('maps a non-zero exit to launch_failed', async () => {
    const failure = Object.assign(new Error('Unable to find application'), { code: 1 })
    const execFile = vi.fn().mockRejectedValue(failure)

    await expect(launchMac('com.example.Missing', execFile)).resolves.toEqual({
      ok: false,
      error: 'launch_failed',
    })
  })

  it('maps a spawn failure to launch_failed', async () => {
    const failure = Object.assign(new Error('spawn open ENOENT'), { code: 'ENOENT' })
    const execFile = vi.fn().mockRejectedValue(failure)

    await expect(launchMac('com.apple.Safari', execFile)).resolves.toEqual({
      ok: false,
      error: 'launch_failed',
    })
  })
})
