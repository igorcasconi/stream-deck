import { execFile as execFileCb } from 'node:child_process'
import { promisify } from 'node:util'
import type { VolumeApi, VolumeReading } from '../../audio/volume-api'

type ExecFile = (file: string, args: readonly string[]) => Promise<{ stdout: string }>

const field = (settings: string, name: string) =>
  new RegExp(`${name}:([^,]+)`).exec(settings)?.[1]?.trim()

/** Parses `get volume settings`, e.g. `output volume:100, input volume:31, …, output muted:false`. */
export const parseVolumeSettings = (settings: string): VolumeReading => {
  const input = Number(field(settings, 'input volume'))
  return {
    outputMuted: field(settings, 'output muted') === 'true',
    // `missing value` (no input device) parses to NaN
    inputVolume: Number.isFinite(input) ? input : null,
  }
}

export const createMacVolume = (execFile: ExecFile = promisify(execFileCb)): VolumeApi => {
  const script = (source: string) => execFile('osascript', ['-e', source])
  return {
    read: async () => parseVolumeSettings((await script('get volume settings')).stdout),
    setOutputMuted: async (muted) => {
      await script(`set volume output muted ${muted}`)
    },
    setInputVolume: async (level) => {
      await script(`set volume input volume ${Math.round(level)}`)
    },
  }
}
