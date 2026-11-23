import { useEffect } from 'react'
import type { ProfileId } from '@/features/profiles/store'
import { selectConnection, useConnectionStore } from './store'
import { startConnectionSync } from './sync'

export const useConnection = (profileId: ProfileId | null) => {
  const status = useConnectionStore((state) => selectConnection(profileId)(state).status)
  const metrics = useConnectionStore((state) => selectConnection(profileId)(state).metrics)
  return { status, metrics }
}

/** Mount once at the app root: keeps the active profile connected for the app's lifetime. */
export const useConnectionSync = () => useEffect(() => startConnectionSync(), [])
