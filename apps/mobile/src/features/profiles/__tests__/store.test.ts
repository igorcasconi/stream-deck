import type { AgentInfo, PairingPayload } from '@stream-deck/shared'
import { PROTOCOL_VERSION } from '@stream-deck/shared'
import { storage } from '@/lib/storage'
import {
  PROFILES_STORAGE_KEY,
  GRID,
  SLOT_COUNT,
  createProfilesStore,
  selectActiveProfile,
} from '@/features/profiles/store'

const pairing = (overrides: Partial<PairingPayload> = {}): PairingPayload => ({
  v: PROTOCOL_VERSION,
  id: 'agent-1',
  h: '192.168.0.10',
  p: 4455,
  t: 'token-a',
  ...overrides,
})

const info = (overrides: Partial<AgentInfo> = {}): AgentInfo => ({
  agentId: 'agent-1',
  hostname: 'desk-pc',
  os: 'windows',
  agentVersion: '0.1.0',
  ...overrides,
})

const app = { appId: 'com.app.one', appName: 'One' }

const setup = () => {
  let seq = 0
  return createProfilesStore({ createId: () => `id-${++seq}`, now: () => 1000 })
}

describe('profiles store', () => {
  beforeEach(() => storage.clearAll())

  it('creates profile from pairing with empty 2x4 grid and sets it active', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    const profile = store.getState().profiles[id]
    expect(profile).toMatchObject({
      agentId: 'agent-1',
      name: 'desk-pc',
      os: 'windows',
      host: '192.168.0.10',
      port: 4455,
      token: 'token-a',
      grid: { rows: 2, cols: 4 },
      createdAt: 1000,
    })
    expect(profile.pages).toHaveLength(1)
    expect(profile.pages[0]).toEqual(Array(SLOT_COUNT).fill(null))
    expect(store.getState().activeId).toBe(id)
  })

  it('keeps current active profile when pairing a second agent', () => {
    const store = setup()
    const first = store.getState().upsertFromPairing(pairing(), info())
    const second = store
      .getState()
      .upsertFromPairing(pairing({ id: 'agent-2' }), info({ agentId: 'agent-2' }))
    expect(second).not.toBe(first)
    expect(store.getState().activeId).toBe(first)
  })

  it('re-pair with same agentId updates connection and keeps buttons and name', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    store.getState().rename(id, 'Office')
    store.getState().addButton(id, 0, app)
    const before = store.getState().profiles[id]

    const again = store
      .getState()
      .upsertFromPairing(pairing({ h: '10.0.0.5', p: 5000, t: 'token-b' }), info({ os: 'macos' }))

    const after = store.getState().profiles[again]
    expect(again).toBe(id)
    expect(Object.keys(store.getState().profiles)).toHaveLength(1)
    expect(after).toMatchObject({ host: '10.0.0.5', port: 5000, token: 'token-b', os: 'macos' })
    expect(after.name).toBe('Office')
    expect(after.pages).toBe(before.pages)
  })

  it('setActive ignores unknown ids', () => {
    const store = setup()
    store.getState().upsertFromPairing(pairing(), info())
    const second = store
      .getState()
      .upsertFromPairing(pairing({ id: 'agent-2' }), info({ agentId: 'agent-2' }))
    store.getState().setActive(second)
    expect(store.getState().activeId).toBe(second)
    store.getState().setActive('nope')
    expect(store.getState().activeId).toBe(second)
    expect(selectActiveProfile(store.getState())?.id).toBe(second)
  })

  it('rename trims and ignores blank names', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    store.getState().rename(id, '  Studio  ')
    expect(store.getState().profiles[id].name).toBe('Studio')
    store.getState().rename(id, '   ')
    expect(store.getState().profiles[id].name).toBe('Studio')
  })

  it('removing active profile moves active to another, then to null', () => {
    const store = setup()
    const first = store.getState().upsertFromPairing(pairing(), info())
    const second = store
      .getState()
      .upsertFromPairing(pairing({ id: 'agent-2' }), info({ agentId: 'agent-2' }))

    store.getState().remove(first)
    expect(store.getState().profiles[first]).toBeUndefined()
    expect(store.getState().activeId).toBe(second)

    store.getState().remove(second)
    expect(store.getState().activeId).toBeNull()
    expect(selectActiveProfile(store.getState())).toBeNull()
  })

  it('removing inactive profile keeps active', () => {
    const store = setup()
    const first = store.getState().upsertFromPairing(pairing(), info())
    const second = store
      .getState()
      .upsertFromPairing(pairing({ id: 'agent-2' }), info({ agentId: 'agent-2' }))
    store.getState().remove(second)
    expect(store.getState().activeId).toBe(first)
    expect(Object.keys(store.getState().profiles)).toEqual([first])
  })

  it('addButton fills an empty slot immutably', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    const before = store.getState().profiles[id]
    const buttonId = store.getState().addButton(id, 4, app)
    const after = store.getState().profiles[id]
    expect(after.pages[0][4]).toEqual({ id: buttonId, ...app })
    expect(before.pages[0][4]).toBeNull()
    expect(after).not.toBe(before)
  })

  it('addButton rejects occupied, out-of-range slots and unknown profiles', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    store.getState().addButton(id, 0, app)
    const snapshot = store.getState().profiles
    expect(store.getState().addButton(id, 0, { appId: 'x', appName: 'X' })).toBeNull()
    expect(store.getState().addButton(id, -1, app)).toBeNull()
    expect(store.getState().addButton(id, SLOT_COUNT, app)).toBeNull()
    expect(store.getState().addButton(id, 1.5, app)).toBeNull()
    expect(store.getState().addButton('nope', 1, app)).toBeNull()
    expect(store.getState().profiles).toBe(snapshot)
  })

  it('updateButton patches and removeButton clears the slot', () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    const buttonId = store.getState().addButton(id, 2, app) as string
    store.getState().updateButton(id, buttonId, { label: 'Uno' })
    expect(store.getState().profiles[id].pages[0][2]).toEqual({
      id: buttonId,
      ...app,
      label: 'Uno',
    })
    store.getState().removeButton(id, buttonId)
    expect(store.getState().profiles[id].pages[0][2]).toBeNull()
  })

  it('persists data only and rehydrates profiles, buttons and active profile', async () => {
    const store = setup()
    const first = store.getState().upsertFromPairing(pairing(), info())
    const second = store
      .getState()
      .upsertFromPairing(pairing({ id: 'agent-2' }), info({ agentId: 'agent-2' }))
    store.getState().setActive(second)
    store.getState().addButton(second, 3, app)

    const raw = JSON.parse(storage.getString(PROFILES_STORAGE_KEY) as string)
    expect(Object.keys(raw.state).sort()).toEqual(['activeId', 'profiles'])

    const restored = setup()
    await restored.persist.rehydrate()
    expect(restored.getState().activeId).toBe(second)
    expect(restored.getState().profiles).toEqual(store.getState().profiles)
    expect(restored.getState().profiles[first].name).toBe('desk-pc')
  })

  it('keeps the saved grid of an existing profile on rehydrate (no migration)', async () => {
    const store = setup()
    const id = store.getState().upsertFromPairing(pairing(), info())
    const raw = JSON.parse(storage.getString(PROFILES_STORAGE_KEY) as string)
    raw.state.profiles[id].grid = { rows: 3, cols: 5 }
    raw.state.profiles[id].pages = [Array(15).fill(null)]
    storage.set(PROFILES_STORAGE_KEY, JSON.stringify(raw))

    const restored = setup()
    await restored.persist.rehydrate()
    expect(restored.getState().profiles[id].grid).toEqual({ rows: 3, cols: 5 })
    expect(restored.getState().profiles[id].pages[0]).toHaveLength(15)
  })

  describe('grid (P2)', () => {
    const withButtons = (count: number) => {
      const store = setup()
      const id = store.getState().upsertFromPairing(pairing(), info())
      Array.from({ length: count }, (_, i) =>
        store
          .getState()
          .addButton(
            id,
            i % SLOT_COUNT,
            { appId: `app.${i}`, appName: `App ${i}` },
            Math.floor(i / SLOT_COUNT),
          ),
      )
      const appIds = () =>
        store.getState().profiles[id].pages.map((page) => page.map((slot) => slot?.appId ?? null))
      return { store, id, appIds }
    }

    it('setGrid 2×4 → 2×3 with 10 buttons: 2 pages, order preserved, persisted', () => {
      const { store, id, appIds } = withButtons(10)
      store.getState().setGrid(id, { rows: 2, cols: 3 })
      expect(store.getState().profiles[id].grid).toEqual({ rows: 2, cols: 3 })
      expect(appIds()).toEqual([
        ['app.0', 'app.1', 'app.2', 'app.3', 'app.4', 'app.5'],
        ['app.6', 'app.7', 'app.8', 'app.9', null, null],
      ])
      expect(storage.getString(PROFILES_STORAGE_KEY)).toContain('"rows":2')
    })

    it('setGrid ignores invalid sizes', () => {
      const { store, id } = withButtons(1)
      store.getState().setGrid(id, { rows: 0, cols: 3 })
      expect(store.getState().profiles[id].grid).toEqual(GRID)
    })

    it('moveButton moves across pages and swaps occupied targets', () => {
      const { store, id, appIds } = withButtons(8)
      store.getState().setGrid(id, { rows: 2, cols: 2 })
      store.getState().moveButton(id, { page: 0, slot: 0 }, { page: 1, slot: 3 })
      expect(appIds()).toEqual([
        ['app.7', 'app.1', 'app.2', 'app.3'],
        ['app.4', 'app.5', 'app.6', 'app.0'],
      ])
      store.getState().moveButton(id, { page: 1, slot: 3 }, { page: 0, slot: 1 })
      expect(appIds()).toEqual([
        ['app.7', 'app.0', 'app.2', 'app.3'],
        ['app.4', 'app.5', 'app.6', 'app.1'],
      ])
    })

    it('moveButton ignores empty sources and out-of-range targets', () => {
      const { store, id, appIds } = withButtons(2)
      const before = appIds()
      store.getState().moveButton(id, { page: 0, slot: 9 }, { page: 0, slot: 0 })
      store.getState().moveButton(id, { page: 0, slot: 0 }, { page: 5, slot: 0 })
      expect(appIds()).toEqual(before)
    })

    it('addButton on the page after the last appends a page; removing its only button trims it', () => {
      const { store, id } = withButtons(0)
      const buttonId = store.getState().addButton(id, 2, app, 1)
      expect(store.getState().profiles[id].pages).toHaveLength(2)
      store.getState().removeButton(id, buttonId!)
      expect(store.getState().profiles[id].pages).toHaveLength(1)
      expect(store.getState().addButton(id, 0, app, 2)).toBeNull()
    })
  })
})
