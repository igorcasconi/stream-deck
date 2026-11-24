import QRCode from 'qrcode'
import { encodePairing, pairingSchema, PROTOCOL_VERSION } from '@stream-deck/shared'
import type { Identity } from './identity'
import { pickLanAddress } from './network'

export const resolveHost = (override?: string): string => {
  const host = pickLanAddress(override)
  if (!pairingSchema.shape.h.safeParse(host).success) {
    throw new Error(`Invalid --host: ${host}. Use an IPv4 address.`)
  }
  return host
}

export const pairingPayload = (identity: Identity, host: string, port: number): string =>
  encodePairing({ v: PROTOCOL_VERSION, id: identity.agentId, h: host, p: port, t: identity.token })

export const renderPairingQr = async (payload: string): Promise<string> => {
  const qr = await QRCode.toString(payload, { type: 'terminal', small: true })
  return `Scan this QR code with the Stream Deck app:\n\n${qr}`
}
