import type { AgentInfo, Os, PairingPayload } from '@stream-deck/shared'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createId } from '@/lib/id'
import { zustandStorage } from '@/lib/storage'
import type { Grid, SlotPosition } from './grid-layout'
import {
  emptyPage,
  isValidGrid,
  isValidPosition,
  moveSlot,
  pageSize,
  placeAt,
  reflow,
  slotAt,
  trimPages,
} from './grid-layout'

export const GRID = { rows: 3, cols: 5 } as const
export const SLOT_COUNT = GRID.rows * GRID.cols

export type ProfileId = string

export interface DeckButton {
  id: string
  appId: string
  appName: string
  label?: string
}

export type DeckButtonInput = Omit<DeckButton, 'id'>
export type DeckButtonPatch = Partial<DeckButtonInput>
export type DeckSlot = DeckButton | null

export interface Profile {
  id: ProfileId
  agentId: string
  name: string
  os: Os
  host: string
  port: number
  token: string
  grid: { rows: number; cols: number }
  pages: DeckSlot[][]
  createdAt: number
}

export interface ProfilesState {
  profiles: Record<ProfileId, Profile>
  activeId: ProfileId | null
}

export interface ProfilesActions {
  upsertFromPairing: (pairing: PairingPayload, info: AgentInfo) => ProfileId
  setActive: (id: ProfileId) => void
  rename: (id: ProfileId, name: string) => void
  remove: (id: ProfileId) => void
  /**
   * Returns the button id, or null if profile unknown, position out of range or occupied.
   * `page` may be one past the last page: a new page is appended.
   */
  addButton: (
    profileId: ProfileId,
    slot: number,
    app: DeckButtonInput,
    page?: number,
  ) => string | null
  /** Re-lays buttons for the new size; none are lost (overflow goes to later pages). */
  setGrid: (profileId: ProfileId, grid: Grid) => void
  /** Moves a button (also across pages); an occupied target swaps. */
  moveButton: (profileId: ProfileId, from: SlotPosition, to: SlotPosition) => void
  updateButton: (profileId: ProfileId, buttonId: string, patch: DeckButtonPatch) => void
  removeButton: (profileId: ProfileId, buttonId: string) => void
}

export type ProfilesStore = ProfilesState & ProfilesActions

interface ProfilesDeps {
  createId?: () => string
  now?: () => number
}

export const PROFILES_STORAGE_KEY = 'profiles'

const emptyPages = (): DeckSlot[][] => [emptyPage<DeckButton>(SLOT_COUNT)]

const mapSlots = (profile: Profile, fn: (slot: DeckSlot) => DeckSlot): Profile => ({
  ...profile,
  pages: profile.pages.map((page) => page.map(fn)),
})

const withProfile = (
  state: ProfilesState,
  id: ProfileId,
  fn: (profile: Profile) => Profile,
): Partial<ProfilesState> => {
  const profile = state.profiles[id]
  if (!profile) return state
  return { profiles: { ...state.profiles, [id]: fn(profile) } }
}

export const selectActiveProfile = (state: ProfilesState): Profile | null =>
  state.activeId ? (state.profiles[state.activeId] ?? null) : null

export const createProfilesStore = ({
  createId: newId = createId,
  now = Date.now,
}: ProfilesDeps = {}) =>
  create<ProfilesStore>()(
    persist(
      (set, get) => ({
        profiles: {},
        activeId: null,

        upsertFromPairing: (pairing, info) => {
          const connection = { host: pairing.h, port: pairing.p, token: pairing.t, os: info.os }
          const existing = Object.values(get().profiles).find((p) => p.agentId === info.agentId)
          if (existing) {
            set((state) => withProfile(state, existing.id, (p) => ({ ...p, ...connection })))
            return existing.id
          }
          const profile: Profile = {
            id: newId(),
            agentId: info.agentId,
            name: info.hostname,
            ...connection,
            grid: { ...GRID },
            pages: emptyPages(),
            createdAt: now(),
          }
          set((state) => ({
            profiles: { ...state.profiles, [profile.id]: profile },
            activeId: state.activeId ?? profile.id,
          }))
          return profile.id
        },

        setActive: (id) => {
          if (!get().profiles[id]) return
          set({ activeId: id })
        },

        rename: (id, name) => {
          const trimmed = name.trim()
          if (!trimmed) return
          set((state) => withProfile(state, id, (p) => ({ ...p, name: trimmed })))
        },

        remove: (id) =>
          set((state) => {
            if (!state.profiles[id]) return state
            const { [id]: _removed, ...profiles } = state.profiles
            if (state.activeId !== id) return { profiles }
            return { profiles, activeId: Object.keys(profiles)[0] ?? null }
          }),

        addButton: (profileId, slot, app, page = 0) => {
          const profile = get().profiles[profileId]
          if (!profile) return null
          const position = { page, slot }
          const size = pageSize(profile.grid)
          if (!isValidPosition(position, profile.pages.length, size)) return null
          if (slotAt(profile.pages, position)) return null
          const button: DeckButton = { ...app, id: newId() }
          set((state) =>
            withProfile(state, profileId, (p) => ({
              ...p,
              pages: placeAt(p.pages, position, button, size),
            })),
          )
          return button.id
        },

        setGrid: (profileId, grid) => {
          if (!isValidGrid(grid)) return
          set((state) =>
            withProfile(state, profileId, (p) => ({
              ...p,
              grid: { rows: grid.rows, cols: grid.cols },
              pages: reflow(p.pages, pageSize(grid)),
            })),
          )
        },

        moveButton: (profileId, from, to) => {
          const profile = get().profiles[profileId]
          if (!profile) return
          const size = pageSize(profile.grid)
          const count = profile.pages.length
          const valid = isValidPosition(from, count - 1, size) && isValidPosition(to, count, size)
          if (!valid || !slotAt(profile.pages, from)) return
          set((state) =>
            withProfile(state, profileId, (p) => ({
              ...p,
              pages: moveSlot(p.pages, from, to, size),
            })),
          )
        },

        updateButton: (profileId, buttonId, patch) =>
          set((state) =>
            withProfile(state, profileId, (p) =>
              mapSlots(p, (slot) => (slot?.id === buttonId ? { ...slot, ...patch } : slot)),
            ),
          ),

        removeButton: (profileId, buttonId) =>
          set((state) =>
            withProfile(state, profileId, (p) => {
              const cleared = mapSlots(p, (slot) => (slot?.id === buttonId ? null : slot))
              return { ...cleared, pages: trimPages(cleared.pages) }
            }),
          ),
      }),
      {
        name: PROFILES_STORAGE_KEY,
        version: 1,
        storage: createJSONStorage(() => zustandStorage),
        partialize: ({ profiles, activeId }): ProfilesState => ({ profiles, activeId }),
      },
    ),
  )

export const useProfilesStore = createProfilesStore()
