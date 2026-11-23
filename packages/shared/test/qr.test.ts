import { describe, expect, it } from 'vitest'
import { decodePairing, encodePairing, type PairingPayload } from '../src/qr'

const valid: PairingPayload = {
  v: 1,
  id: '8f3a2c1e-0000-4000-8000-000000000001',
  h: '192.168.0.10',
  p: 47821,
  t: 'abcDEF123_-xyz',
}

const encodeRaw = (value: unknown) => JSON.stringify(value)

describe('pairing codec', () => {
  it('round-trips a valid payload', () => {
    expect(decodePairing(encodePairing(valid))).toEqual(valid)
  })

  it('returns null for arbitrary text', () => {
    expect(decodePairing('https://example.com')).toBeNull()
  })

  it('returns null for JSON missing fields', () => {
    const withoutToken = { v: valid.v, id: valid.id, h: valid.h, p: valid.p }
    expect(decodePairing(encodeRaw(withoutToken))).toBeNull()
  })

  it('returns null for a different protocol version', () => {
    expect(decodePairing(encodeRaw({ ...valid, v: 2 }))).toBeNull()
  })

  it('returns null for ports outside 1-65535 or non-integer', () => {
    ;[0, 65536, 80.5].forEach((p) => expect(decodePairing(encodeRaw({ ...valid, p }))).toBeNull())
  })

  it('returns null for non-IPv4 hosts', () => {
    ;['mac.local', '256.1.1.1', '192.168.0'].forEach((h) =>
      expect(decodePairing(encodeRaw({ ...valid, h }))).toBeNull(),
    )
  })

  it('returns null for tokens outside base64url alphabet', () => {
    expect(decodePairing(encodeRaw({ ...valid, t: 'abc+/=' }))).toBeNull()
  })

  it('throws when encoding an invalid payload', () => {
    expect(() => encodePairing({ ...valid, p: 0 })).toThrow()
  })
})
