import type { AudioState, AudioTarget } from '@stream-deck/shared'
import type { VolumeApi, VolumeReading } from './volume-api'

export type AudioMonitorOptions = {
  intervalMs?: number
  /** Input level restored on unmute when no earlier level is known (e.g. agent restarted muted). */
  defaultInputLevel?: number
}

export type AudioMonitor = {
  /** Starts polling; returns the stop function (fits `createClientGate`). */
  start: () => () => void
  /** Last known state, or null before the first successful read. */
  snapshot: () => AudioState | null
  setMuted: (target: AudioTarget, muted: boolean) => Promise<AudioState>
}

// macOS has no input mute: a zero input volume is what "muted microphone" means here
export const toAudioState = ({ outputMuted, inputVolume }: VolumeReading): AudioState => ({
  outputMuted,
  inputMuted: inputVolume === null ? null : inputVolume === 0,
})

const sameState = (a: AudioState | null, b: AudioState) =>
  a?.outputMuted === b.outputMuted && a.inputMuted === b.inputMuted

export const createAudioMonitor = (
  volume: VolumeApi,
  onChange: (state: AudioState) => void,
  { intervalMs = 2000, defaultInputLevel = 50 }: AudioMonitorOptions = {},
): AudioMonitor => {
  let current: AudioState | null = null
  // Last non-zero input level seen, so unmuting restores it even if the mute came from the Mac
  let inputLevel: number | null = null

  const refresh = async (): Promise<AudioState> => {
    const reading = await volume.read()
    if (reading.inputVolume) inputLevel = reading.inputVolume
    const state = toAudioState(reading)
    if (!sameState(current, state)) {
      current = state
      onChange(state)
    }
    return state
  }

  // Chained timeouts (as in `startSampling`): a slow osascript never overlaps the next poll
  const start = () => {
    let stopped = false
    let timer: NodeJS.Timeout | undefined
    const tick = async () => {
      await refresh().catch(() => undefined)
      if (stopped) return
      timer = setTimeout(() => void tick(), intervalMs)
    }
    void tick()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }

  const setInputMuted = async (muted: boolean) => {
    if (!muted) return volume.setInputVolume(inputLevel ?? defaultInputLevel)
    const { inputVolume } = await volume.read()
    if (inputVolume) inputLevel = inputVolume
    return volume.setInputVolume(0)
  }

  const setMuted = async (target: AudioTarget, muted: boolean) => {
    await (target === 'output' ? volume.setOutputMuted(muted) : setInputMuted(muted))
    return refresh()
  }

  return { start, snapshot: () => current, setMuted }
}
