import { describe, expect, it, vi } from 'vitest'
import { createMacVolume, parseVolumeSettings } from '../../../src/platform/mac/volume'

const SETTINGS = 'output volume:100, input volume:31, alert volume:100, output muted:false\n'

describe('parseVolumeSettings', () => {
  it('reads output mute and input volume', () => {
    expect(parseVolumeSettings(SETTINGS)).toEqual({ outputMuted: false, inputVolume: 31 })
    expect(parseVolumeSettings(SETTINGS.replace('muted:false', 'muted:true'))).toMatchObject({
      outputMuted: true,
    })
  })

  it('maps a missing input device to null', () => {
    const settings =
      'output volume:50, input volume:missing value, alert volume:100, output muted:false'
    expect(parseVolumeSettings(settings).inputVolume).toBeNull()
  })
})

describe('createMacVolume', () => {
  const setup = () => {
    const execFile = vi.fn().mockResolvedValue({ stdout: SETTINGS })
    return { execFile, volume: createMacVolume(execFile) }
  }

  it('reads through osascript without a shell', async () => {
    const { execFile, volume } = setup()
    await expect(volume.read()).resolves.toEqual({ outputMuted: false, inputVolume: 31 })
    expect(execFile.mock.calls).toEqual([['osascript', ['-e', 'get volume settings']]])
  })

  it('sets output mute and a rounded input volume', async () => {
    const { execFile, volume } = setup()
    await volume.setOutputMuted(true)
    await volume.setInputVolume(31.6)
    expect(execFile.mock.calls).toEqual([
      ['osascript', ['-e', 'set volume output muted true']],
      ['osascript', ['-e', 'set volume input volume 32']],
    ])
  })

  it('propagates osascript failures', async () => {
    const execFile = vi.fn().mockRejectedValue(new Error('boom'))
    await expect(createMacVolume(execFile).setOutputMuted(false)).rejects.toThrow('boom')
  })
})
