import type { AgentInfo, PairingPayload } from '@stream-deck/shared'
import { decodePairing } from '@stream-deck/shared'
import type { ProfileId, ProfilesActions } from '@/features/profiles/store'
import { useProfilesStore } from '@/features/profiles/store'
import type { ConnectionManager } from './connection-manager'
import { connectionManager } from './connection-manager'
import type { ProbeErrorCode } from './probe'
import { ProbeError, probeAgent } from './probe'
import type { AgentAddress } from './socket'

export type PairError = 'invalid_qr' | ProbeErrorCode

export type PairResult = { ok: true; profileId: ProfileId } | { ok: false; error: PairError }

export interface PairDeps {
  decode?: (raw: string) => PairingPayload | null
  probe?: (address: AgentAddress) => Promise<AgentInfo>
  profiles?: Pick<ProfilesActions, 'upsertFromPairing' | 'setActive'>
  manager?: Pick<ConnectionManager, 'connect'>
}

const toProbeErrorCode = (error: unknown): ProbeErrorCode =>
  error instanceof ProbeError ? error.code : 'unreachable'

/** QR → handshake → profile upsert (create or re-pair) → active → connect. Never throws. */
export const pairFromQr = async (
  raw: string,
  {
    decode = decodePairing,
    probe = probeAgent,
    profiles = useProfilesStore.getState(),
    manager = connectionManager,
  }: PairDeps = {},
): Promise<PairResult> => {
  const pairing = decode(raw)
  if (!pairing) return { ok: false, error: 'invalid_qr' }

  const address = { host: pairing.h, port: pairing.p, token: pairing.t }
  const info = await probe(address).catch((error: unknown) => toProbeErrorCode(error))
  if (typeof info === 'string') return { ok: false, error: info }

  const profileId = profiles.upsertFromPairing(pairing, info)
  profiles.setActive(profileId)
  manager.connect({ id: profileId, ...address })
  return { ok: true, profileId }
}
