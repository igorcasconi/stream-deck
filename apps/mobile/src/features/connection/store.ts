import type { AgentInfo, Metrics } from '@stream-deck/shared'
import { create } from 'zustand'
import type { ProfileId } from '@/features/profiles/store'

export type ConnectionStatus =
  'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline' | 'unauthorized'

export interface ProfileConnection {
  status: ConnectionStatus
  metrics: Metrics | null
  info: AgentInfo | null
}

export interface ConnectionState {
  connections: Record<ProfileId, ProfileConnection>
}

export interface ConnectionActions {
  setStatus: (id: ProfileId, status: ConnectionStatus) => void
  setInfo: (id: ProfileId, info: AgentInfo) => void
  setMetrics: (id: ProfileId, metrics: Metrics) => void
  /** Back to idle and forget metrics (info is kept: it identifies the agent). */
  reset: (id: ProfileId) => void
}

export type ConnectionStore = ConnectionState & ConnectionActions

export const IDLE_CONNECTION: ProfileConnection = { status: 'idle', metrics: null, info: null }

const patch = (
  state: ConnectionState,
  id: ProfileId,
  changes: Partial<ProfileConnection>,
): ConnectionState => ({
  connections: {
    ...state.connections,
    [id]: { ...(state.connections[id] ?? IDLE_CONNECTION), ...changes },
  },
})

export const selectConnection =
  (id: ProfileId | null) =>
  (state: ConnectionState): ProfileConnection =>
    (id && state.connections[id]) || IDLE_CONNECTION

export const createConnectionStore = () =>
  create<ConnectionStore>()((set) => ({
    connections: {},
    setStatus: (id, status) =>
      set((state) => {
        if (state.connections[id]?.status === status) return state
        return patch(state, id, { status })
      }),
    setInfo: (id, info) => set((state) => patch(state, id, { info })),
    setMetrics: (id, metrics) => set((state) => patch(state, id, { metrics })),
    reset: (id) => set((state) => patch(state, id, { status: 'idle', metrics: null })),
  }))

export type ConnectionStoreApi = ReturnType<typeof createConnectionStore>

export const useConnectionStore = createConnectionStore()
