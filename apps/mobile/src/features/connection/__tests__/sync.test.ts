import NetInfo from '@react-native-community/netinfo'
import type { NetInfoState } from '@react-native-community/netinfo'
import { act, renderHook } from '@testing-library/react-native'
import { AppState } from 'react-native'
import type { AppStateStatus } from 'react-native'
import type { Profile } from '@/features/profiles/store'
import { createProfilesStore } from '@/features/profiles/store'
import type { ConnectionManager } from '../connection-manager'
import { startConnectionSync } from '../sync'
import { useConnectionStore } from '../store'
import { useConnection } from '../use-connection'

const pairing = (id: string, h = '10.0.0.1') => ({ v: 1 as const, id, h, p: 4455, t: `tok-${id}` })
const info = (agentId: string) => ({
  agentId,
  hostname: agentId,
  os: 'windows' as const,
  agentVersion: '0.1.0',
})

const fakeManager = (): jest.Mocked<ConnectionManager> => ({
  connect: jest.fn(),
  disconnect: jest.fn(),
  request: jest.fn(),
  reconnectNow: jest.fn(),
  setNetworkAvailable: jest.fn(),
  dispose: jest.fn(),
})

const lastNetInfoListener = () =>
  jest.mocked(NetInfo.addEventListener).mock.calls.at(-1)?.[0] as (state: NetInfoState) => void

describe('startConnectionSync', () => {
  const appStateRemove = jest.fn()
  let appStateListener: (state: AppStateStatus) => void = () => {}

  beforeEach(() => {
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      appStateListener = listener
      return { remove: appStateRemove }
    })
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  it('connects only the active profile and follows switches and re-pairs', () => {
    const profiles = createProfilesStore()
    const firstId = profiles.getState().upsertFromPairing(pairing('a'), info('a'))
    const secondId = profiles.getState().upsertFromPairing(pairing('b'), info('b'))
    const manager = fakeManager()

    const stop = startConnectionSync({ manager, profiles })
    expect(manager.connect).toHaveBeenCalledTimes(1)
    expect(manager.connect).toHaveBeenLastCalledWith(expect.objectContaining({ id: firstId }))

    profiles.getState().rename(firstId, 'Desk')
    expect(manager.connect).toHaveBeenCalledTimes(1)

    profiles.getState().setActive(secondId)
    expect(manager.disconnect).toHaveBeenCalledWith(firstId)
    expect(manager.connect).toHaveBeenLastCalledWith(expect.objectContaining({ id: secondId }))

    profiles.getState().upsertFromPairing(pairing('b', '10.0.0.9'), info('b'))
    expect(manager.connect).toHaveBeenLastCalledWith(
      expect.objectContaining<Partial<Profile>>({ id: secondId, host: '10.0.0.9' }),
    )
    expect(manager.disconnect).toHaveBeenCalledTimes(1)

    stop()
    expect(manager.disconnect).toHaveBeenLastCalledWith(secondId)
    expect(appStateRemove).toHaveBeenCalled()
  })

  it('maps NetInfo connectivity and AppState active to the manager', () => {
    const manager = fakeManager()
    const stop = startConnectionSync({ manager, profiles: createProfilesStore() })

    lastNetInfoListener()({ isConnected: false } as NetInfoState)
    expect(manager.setNetworkAvailable).toHaveBeenLastCalledWith(false)
    lastNetInfoListener()({ isConnected: true } as NetInfoState)
    expect(manager.setNetworkAvailable).toHaveBeenLastCalledWith(true)

    appStateListener('background')
    expect(manager.reconnectNow).not.toHaveBeenCalled()
    appStateListener('active')
    expect(manager.reconnectNow).toHaveBeenCalledTimes(1)
    stop()
  })
})

describe('useConnection', () => {
  it('returns idle defaults and reacts to status and metrics updates', async () => {
    const { result } = await renderHook(() => useConnection('p-hook'))
    expect(result.current).toEqual({ status: 'idle', metrics: null })

    const metrics = { cpu: 5, memUsed: 1, memTotal: 2, ts: 3 }
    await act(async () => {
      useConnectionStore.getState().setStatus('p-hook', 'online')
      useConnectionStore.getState().setMetrics('p-hook', metrics)
    })

    expect(result.current).toEqual({ status: 'online', metrics })
  })
})
