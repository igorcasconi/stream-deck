import type { AgentInfo, PairingPayload } from '@stream-deck/shared'
import { PROTOCOL_VERSION, encodePairing } from '@stream-deck/shared'
import { createProfilesStore } from '@/features/profiles/store'
import { storage } from '@/lib/storage'
import { pairFromQr } from '../pair-flow'
import { ProbeError } from '../probe'

const pairing = (overrides: Partial<PairingPayload> = {}): PairingPayload => ({
  v: PROTOCOL_VERSION,
  id: 'agent-1',
  h: '192.168.0.10',
  p: 4455,
  t: 'token-a',
  ...overrides,
})

const info: AgentInfo = {
  agentId: 'agent-1',
  hostname: 'desk-pc',
  os: 'windows',
  agentVersion: '0.1.0',
}

const setup = (probe = jest.fn(() => Promise.resolve(info))) => {
  let n = 0
  const store = createProfilesStore({ createId: () => `p${++n}`, now: () => 1 })
  const manager = { connect: jest.fn() }
  const pair = (raw: string) => pairFromQr(raw, { probe, profiles: store.getState(), manager })
  return { store, manager, probe, pair }
}

beforeEach(() => storage.clearAll())

describe('pairFromQr', () => {
  it('probes, creates the profile, activates it and connects', async () => {
    const { store, manager, probe, pair } = setup()

    const result = await pair(encodePairing(pairing()))

    expect(result).toEqual({ ok: true, profileId: 'p1' })
    expect(probe).toHaveBeenCalledWith({ host: '192.168.0.10', port: 4455, token: 'token-a' })
    expect(store.getState().profiles.p1).toMatchObject({ name: 'desk-pc', token: 'token-a' })
    expect(store.getState().activeId).toBe('p1')
    expect(manager.connect).toHaveBeenCalledWith({
      id: 'p1',
      host: '192.168.0.10',
      port: 4455,
      token: 'token-a',
    })
  })

  it('re-pair with a known agentId updates and activates the existing profile', async () => {
    const { store, manager, pair } = setup()
    await pair(encodePairing(pairing()))
    store.getState().upsertFromPairing(pairing({ id: 'agent-2' }), { ...info, agentId: 'agent-2' })
    store.getState().setActive('p2')

    const result = await pair(encodePairing(pairing({ h: '192.168.0.20', t: 'token-b' })))

    expect(result).toEqual({ ok: true, profileId: 'p1' })
    expect(Object.keys(store.getState().profiles)).toHaveLength(2)
    expect(store.getState().profiles.p1).toMatchObject({ host: '192.168.0.20', token: 'token-b' })
    expect(store.getState().activeId).toBe('p1')
    expect(manager.connect).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 'p1', host: '192.168.0.20', token: 'token-b' }),
    )
  })

  it.each(['not json', '{"v":1}', encodePairing(pairing()).replace('"t":"token-a"', '"t":"a b"')])(
    'invalid QR %p → invalid_qr without probing',
    async (raw) => {
      const { store, manager, probe, pair } = setup()

      expect(await pair(raw)).toEqual({ ok: false, error: 'invalid_qr' })
      expect(probe).not.toHaveBeenCalled()
      expect(manager.connect).not.toHaveBeenCalled()
      expect(store.getState().profiles).toEqual({})
    },
  )

  it.each(['unauthorized', 'unreachable', 'timeout', 'protocol_mismatch'] as const)(
    'probe %s → same error, no profile',
    async (code) => {
      const { store, manager, pair } = setup(jest.fn(() => Promise.reject(new ProbeError(code))))

      expect(await pair(encodePairing(pairing()))).toEqual({ ok: false, error: code })
      expect(store.getState().profiles).toEqual({})
      expect(manager.connect).not.toHaveBeenCalled()
    },
  )

  it('maps an unexpected probe failure to unreachable', async () => {
    const { pair } = setup(jest.fn(() => Promise.reject(new Error('boom'))))

    expect(await pair(encodePairing(pairing()))).toEqual({ ok: false, error: 'unreachable' })
  })
})
