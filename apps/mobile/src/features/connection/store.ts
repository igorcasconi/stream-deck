import type { AgentInfo, AudioState, Metrics } from '@stream-deck/shared'
import { create } from 'zustand'
import { appendSample } from '@/features/metrics/history'
import type { ProfileId } from '@/features/profiles/store'

export type ConnectionStatus =
  'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline' | 'unauthorized'

export interface ProfileConnection {
  status: ConnectionStatus
  metrics: Metrics | null
  /** Recent samples for the home charts; survives `reset` so an offline chart stays visible. */
  history: Metrics[]
  /** Mute state pushed by the agent; null until received (or unsupported). */
  audio: AudioState | null
  info: AgentInfo | null
}

export interface ConnectionState {
  connections: Record<ProfileId, ProfileConnection>
}

export interface ConnectionActions {
  setStatus: (id: ProfileId, status: ConnectionStatus) => void
  setInfo: (id: ProfileId, info: AgentInfo) => void
  setMetrics: (id: ProfileId, metrics: Metrics) => void
  setAudio: (id: ProfileId, audio: AudioState) => void
  /** Back to idle and forget live state: metrics, audio (info and history are kept). */
  reset: (id: ProfileId) => void
}

export type ConnectionStore = ConnectionState & ConnectionActions

export const IDLE_CONNECTION: ProfileConnection = {
  status: 'idle',
  metrics: null,
  history: [],
  audio: null,
  info: null,
}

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
    setMetrics: (id, metrics) =>
      set((state) =>
        patch(state, id, {
          metrics,
          history: appendSample(selectConnection(id)(state).history, metrics),
        }),
      ),
    setAudio: (id, audio) => set((state) => patch(state, id, { audio })),
    reset: (id) => set((state) => patch(state, id, { status: 'idle', metrics: null, audio: null })),
  }))

export type ConnectionStoreApi = ReturnType<typeof createConnectionStore>

export const useConnectionStore = createConnectionStore()
