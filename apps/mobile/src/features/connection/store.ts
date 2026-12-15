import type {
  AgentInfo,
  Artwork,
  AudioState,
  ClaudeUsage,
  MediaState,
  Metrics,
} from '@stream-deck/shared'
import { create } from 'zustand'
import { appendSample } from '@/features/metrics/history'
import type { ProfileId } from '@/features/profiles/store'

export type ConnectionStatus =
  'idle' | 'connecting' | 'online' | 'reconnecting' | 'offline' | 'unauthorized'

/** Now playing plus its artwork (kept across updates that omit it). */
export type MediaView = MediaState & { artwork: Artwork | null }

export interface ProfileConnection {
  status: ConnectionStatus
  metrics: Metrics | null
  /** Recent samples for the home charts; survives `reset` so an offline chart stays visible. */
  history: Metrics[]
  /** Mute state pushed by the agent; null until received (or unsupported). */
  audio: AudioState | null
  /** Now playing pushed by the agent; null when nothing plays (or unsupported). */
  media: MediaView | null
  /** Claude usage pushed by the agent; null hides the card. Survives `reset` (shown dimmed). */
  claude: ClaudeUsage | null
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
  /** `artwork` undefined keeps the current one; null clears it. */
  setMedia: (id: ProfileId, media: MediaState | null, artwork?: Artwork | null) => void
  setClaude: (id: ProfileId, claude: ClaudeUsage | null) => void
  /** Back to idle and forget live state: metrics, audio, media (info, history, claude are kept). */
  reset: (id: ProfileId) => void
}

export type ConnectionStore = ConnectionState & ConnectionActions

export const IDLE_CONNECTION: ProfileConnection = {
  status: 'idle',
  metrics: null,
  history: [],
  audio: null,
  media: null,
  claude: null,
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
    setMedia: (id, media, artwork) =>
      set((state) => {
        const current = selectConnection(id)(state).media
        const kept = artwork === undefined ? (current?.artwork ?? null) : artwork
        return patch(state, id, { media: media && { ...media, artwork: kept } })
      }),
    setClaude: (id, claude) => set((state) => patch(state, id, { claude })),
    reset: (id) =>
      set((state) => patch(state, id, { status: 'idle', metrics: null, audio: null, media: null })),
  }))

export type ConnectionStoreApi = ReturnType<typeof createConnectionStore>

export const useConnectionStore = createConnectionStore()
