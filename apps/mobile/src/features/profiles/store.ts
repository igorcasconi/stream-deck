import type { AgentInfo, Os, PairingPayload } from '@stream-deck/shared'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { createId } from '@/lib/id'
import { zustandStorage } from '@/lib/storage'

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
  /** Page 0 only (P1). Returns the button id, or null if profile unknown, slot out of range or occupied. */
  addButton: (profileId: ProfileId, slot: number, app: DeckButtonInput) => string | null
  updateButton: (profileId: ProfileId, buttonId: string, patch: DeckButtonPatch) => void
  removeButton: (profileId: ProfileId, buttonId: string) => void
}

export type ProfilesStore = ProfilesState & ProfilesActions

interface ProfilesDeps {
  createId?: () => string
  now?: () => number
}

export const PROFILES_STORAGE_KEY = 'profiles'

const emptyPages = (): DeckSlot[][] => [Array.from({ length: SLOT_COUNT }, () => null)]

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

        addButton: (profileId, slot, app) => {
          const profile = get().profiles[profileId]
          const inRange = Number.isInteger(slot) && slot >= 0 && slot < SLOT_COUNT
          if (!profile || !inRange || profile.pages[0][slot]) return null
          const button: DeckButton = { ...app, id: newId() }
          set((state) =>
            withProfile(state, profileId, (p) => ({
              ...p,
              pages: p.pages.map((page, i) => (i === 0 ? page.with(slot, button) : page)),
            })),
          )
          return button.id
        },

        updateButton: (profileId, buttonId, patch) =>
          set((state) =>
            withProfile(state, profileId, (p) =>
              mapSlots(p, (slot) => (slot?.id === buttonId ? { ...slot, ...patch } : slot)),
            ),
          ),

        removeButton: (profileId, buttonId) =>
          set((state) =>
            withProfile(state, profileId, (p) =>
              mapSlots(p, (slot) => (slot?.id === buttonId ? null : slot)),
            ),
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
