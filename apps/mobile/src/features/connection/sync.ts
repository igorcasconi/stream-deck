import NetInfo from '@react-native-community/netinfo'
import { AppState } from 'react-native'
import type { Profile } from '@/features/profiles/store'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'
import type { ConnectionManager } from './connection-manager'
import { connectionManager } from './connection-manager'
import { sameAgentAddress } from './socket'

type ProfilesStoreApi = Pick<typeof useProfilesStore, 'getState' | 'subscribe'>

export interface ConnectionSyncDeps {
  manager?: ConnectionManager
  profiles?: ProfilesStoreApi
}

const sameConnection = (a: Profile | null, b: Profile | null): boolean => {
  if (!a || !b) return a === b
  return a.id === b.id && sameAgentAddress(a, b)
}

/**
 * Keeps only the active profile connected (follows the profiles store), feeds NetInfo and
 * AppState into the manager. Returns a cleanup that unsubscribes and disconnects.
 */
export const startConnectionSync = ({
  manager = connectionManager,
  profiles = useProfilesStore,
}: ConnectionSyncDeps = {}): (() => void) => {
  let current: Profile | null = null

  const syncActive = () => {
    const next = selectActiveProfile(profiles.getState())
    if (sameConnection(current, next)) return
    if (current && current.id !== next?.id) manager.disconnect(current.id)
    if (next) manager.connect(next)
    current = next
  }

  syncActive()
  const unsubscribeProfiles = profiles.subscribe(syncActive)
  const unsubscribeNetInfo = NetInfo.addEventListener((state) =>
    manager.setNetworkAvailable(state.isConnected !== false),
  )
  const appStateSubscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') manager.reconnectNow()
  })

  return () => {
    unsubscribeProfiles()
    unsubscribeNetInfo()
    appStateSubscription.remove()
    if (current) manager.disconnect(current.id)
  }
}
