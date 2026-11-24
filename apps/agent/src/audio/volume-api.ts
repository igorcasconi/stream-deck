/** System volume access the audio monitor needs (macOS today; Windows has none yet). */
export type VolumeReading = {
  outputMuted: boolean
  /** 0–100, or null when there is no input device whose volume can be read. */
  inputVolume: number | null
}

export type VolumeApi = {
  read: () => Promise<VolumeReading>
  setOutputMuted: (muted: boolean) => Promise<void>
  setInputVolume: (level: number) => Promise<void>
}
