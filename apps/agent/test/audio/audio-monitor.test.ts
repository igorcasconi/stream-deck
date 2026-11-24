import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAudioMonitor, toAudioState } from '../../src/audio/audio-monitor'
import type { VolumeApi, VolumeReading } from '../../src/audio/volume-api'

// In-memory Mac: setters change what the next read returns
const fakeVolume = (initial: VolumeReading = { outputMuted: false, inputVolume: 40 }) => {
  let reading = { ...initial }
  const api = {
    read: vi.fn(async () => ({ ...reading })),
    setOutputMuted: vi.fn(async (outputMuted: boolean) => {
      reading = { ...reading, outputMuted }
    }),
    setInputVolume: vi.fn(async (inputVolume: number) => {
      reading = { ...reading, inputVolume }
    }),
  } satisfies VolumeApi
  const external = (changes: Partial<VolumeReading>) => {
    reading = { ...reading, ...changes }
  }
  return { api, external }
}

describe('toAudioState', () => {
  it('treats a zero input volume as a muted microphone and no device as unavailable', () => {
    expect(toAudioState({ outputMuted: true, inputVolume: 0 })).toEqual({
      outputMuted: true,
      inputMuted: true,
    })
    expect(toAudioState({ outputMuted: false, inputVolume: null }).inputMuted).toBeNull()
  })
})

describe('createAudioMonitor', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('emits the first reading and then only real changes', async () => {
    const { api, external } = fakeVolume()
    const onChange = vi.fn()
    const stop = createAudioMonitor(api, onChange, { intervalMs: 2000 }).start()

    await vi.advanceTimersByTimeAsync(0)
    expect(onChange.mock.calls).toEqual([[{ outputMuted: false, inputMuted: false }]])
    await vi.advanceTimersByTimeAsync(4000)
    expect(onChange).toHaveBeenCalledTimes(1)

    external({ outputMuted: true })
    await vi.advanceTimersByTimeAsync(2000)
    expect(onChange).toHaveBeenLastCalledWith({ outputMuted: true, inputMuted: false })
    stop()
  })

  it('stops polling when stopped', async () => {
    const { api } = fakeVolume()
    const stop = createAudioMonitor(api, vi.fn()).start()
    await vi.advanceTimersByTimeAsync(0)
    stop()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(api.read).toHaveBeenCalledTimes(1)
  })

  it('keeps the last state when a read fails and recovers on the next tick', async () => {
    const { api } = fakeVolume()
    const onChange = vi.fn()
    const monitor = createAudioMonitor(api, onChange)
    const stop = monitor.start()
    await vi.advanceTimersByTimeAsync(0)
    api.read.mockRejectedValueOnce(new Error('osascript failed'))
    await vi.advanceTimersByTimeAsync(2000)
    expect(monitor.snapshot()).toEqual({ outputMuted: false, inputMuted: false })
    await vi.advanceTimersByTimeAsync(2000)
    expect(api.read).toHaveBeenCalledTimes(3)
    stop()
  })

  it('mutes and unmutes the output, returning and emitting the new state', async () => {
    const { api } = fakeVolume()
    const onChange = vi.fn()
    const monitor = createAudioMonitor(api, onChange)
    await expect(monitor.setMuted('output', true)).resolves.toEqual({
      outputMuted: true,
      inputMuted: false,
    })
    expect(api.setOutputMuted).toHaveBeenCalledWith(true)
    expect(onChange).toHaveBeenLastCalledWith({ outputMuted: true, inputMuted: false })
  })

  it('mutes the microphone by zeroing its volume and restores the previous level', async () => {
    const { api } = fakeVolume({ outputMuted: false, inputVolume: 31 })
    const monitor = createAudioMonitor(api, vi.fn())
    await expect(monitor.setMuted('input', true)).resolves.toMatchObject({ inputMuted: true })
    await expect(monitor.setMuted('input', false)).resolves.toMatchObject({ inputMuted: false })
    expect(api.setInputVolume.mock.calls).toEqual([[0], [31]])
  })

  it('restores the default level when no earlier level is known', async () => {
    const { api } = fakeVolume({ outputMuted: false, inputVolume: 0 })
    const monitor = createAudioMonitor(api, vi.fn(), { defaultInputLevel: 50 })
    await monitor.setMuted('input', false)
    expect(api.setInputVolume).toHaveBeenCalledWith(50)
  })

  it('restores the level seen before an external mute', async () => {
    const { api, external } = fakeVolume({ outputMuted: false, inputVolume: 70 })
    const monitor = createAudioMonitor(api, vi.fn())
    const stop = monitor.start()
    await vi.advanceTimersByTimeAsync(0)
    external({ inputVolume: 0 })
    await vi.advanceTimersByTimeAsync(2000)
    await monitor.setMuted('input', false)
    expect(api.setInputVolume).toHaveBeenCalledWith(70)
    stop()
  })

  it('propagates a failed command', async () => {
    const { api } = fakeVolume()
    api.setOutputMuted.mockRejectedValueOnce(new Error('denied'))
    await expect(createAudioMonitor(api, vi.fn()).setMuted('output', true)).rejects.toThrow(
      'denied',
    )
  })
})
