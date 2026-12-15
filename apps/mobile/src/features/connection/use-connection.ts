import { useEffect } from 'react'
import type { ProfileId } from '@/features/profiles/store'
import { selectConnection, useConnectionStore } from './store'
import { startConnectionSync } from './sync'

/** Status only: metrics arrive every 2 s, so components that don't show them must not subscribe. */
export const useConnectionStatus = (profileId: ProfileId | null) =>
  useConnectionStore((state) => selectConnection(profileId)(state).status)

export const useConnection = (profileId: ProfileId | null) => {
  const status = useConnectionStatus(profileId)
  const metrics = useConnectionStore((state) => selectConnection(profileId)(state).metrics)
  return { status, metrics }
}

export const useMetricsHistory = (profileId: ProfileId | null) =>
  useConnectionStore((state) => selectConnection(profileId)(state).history)

export const useAudioState = (profileId: ProfileId | null) =>
  useConnectionStore((state) => selectConnection(profileId)(state).audio)

export const useMediaState = (profileId: ProfileId | null) =>
  useConnectionStore((state) => selectConnection(profileId)(state).media)

export const useClaudeUsage = (profileId: ProfileId | null) =>
  useConnectionStore((state) => selectConnection(profileId)(state).claude)

/** Mount once at the app root: keeps the active profile connected for the app's lifetime. */
export const useConnectionSync = () => useEffect(() => startConnectionSync(), [])
