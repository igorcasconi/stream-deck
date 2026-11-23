import { z } from 'zod'
import { PROTOCOL_VERSION } from './constants'
import { parseJsonWith } from './parse-json'

const ipv4Octet = '(25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)'
const ipv4 = new RegExp(`^${ipv4Octet}(\\.${ipv4Octet}){3}$`)

export const pairingSchema = z.object({
  v: z.literal(PROTOCOL_VERSION),
  id: z.string().min(1),
  h: z.string().regex(ipv4),
  p: z.number().int().min(1).max(65535),
  t: z.string().regex(/^[A-Za-z0-9_-]+$/),
})

export type PairingPayload = z.infer<typeof pairingSchema>

export const encodePairing = (payload: PairingPayload): string =>
  JSON.stringify(pairingSchema.parse(payload))

export const decodePairing = parseJsonWith(pairingSchema)
