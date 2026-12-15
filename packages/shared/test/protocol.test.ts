import { describe, expect, it } from 'vitest'
import { parseAgentMessage, parseClientMessage } from '../src/protocol'
import { PROTOCOL_VERSION } from '../src/constants'

const json = (value: unknown) => JSON.stringify(value)

describe('parseClientMessage', () => {
  it('accepts auth with token and protocol version', () => {
    const msg = { type: 'auth', token: 'abc', protocol: PROTOCOL_VERSION }
    expect(parseClientMessage(json(msg))).toEqual(msg)
  })

  it('accepts apps.list, app.open and app.icon requests', () => {
    const msgs = [
      { type: 'apps.list', reqId: 'r1' },
      { type: 'app.open', reqId: 'r2', appId: 'com.apple.Safari' },
      { type: 'app.icon', reqId: 'r3', appId: 'com.apple.Safari' },
    ]
    msgs.forEach((msg) => expect(parseClientMessage(json(msg))).toEqual(msg))
  })

  it('accepts audio.mute for each target', () => {
    const msgs = [
      { type: 'audio.mute', reqId: 'r1', target: 'input', muted: true },
      { type: 'audio.mute', reqId: 'r2', target: 'output', muted: false },
    ]
    msgs.forEach((msg) => expect(parseClientMessage(json(msg))).toEqual(msg))
  })

  it('rejects audio.mute with an unknown target or missing flag', () => {
    expect(
      parseClientMessage(json({ type: 'audio.mute', reqId: 'r', target: 'mic', muted: true })),
    ).toBeNull()
    expect(parseClientMessage(json({ type: 'audio.mute', reqId: 'r', target: 'input' }))).toBeNull()
  })

  it('accepts media.command and rejects unknown commands', () => {
    const msg = { type: 'media.command', reqId: 'r1', command: 'next' }
    expect(parseClientMessage(json(msg))).toEqual(msg)
    expect(parseClientMessage(json({ ...msg, command: 'seek' }))).toBeNull()
  })

  it('returns null for invalid JSON', () => {
    expect(parseClientMessage('{not json')).toBeNull()
  })

  it('returns null for unknown type', () => {
    expect(parseClientMessage(json({ type: 'shell.exec', cmd: 'rm' }))).toBeNull()
  })

  it('returns null when required fields are missing', () => {
    expect(parseClientMessage(json({ type: 'app.open', reqId: 'r1' }))).toBeNull()
    expect(parseClientMessage(json({ type: 'auth', protocol: 1 }))).toBeNull()
  })

  it('returns null for empty token or appId', () => {
    expect(parseClientMessage(json({ type: 'auth', token: '', protocol: 1 }))).toBeNull()
    expect(parseClientMessage(json({ type: 'app.open', reqId: 'r1', appId: '' }))).toBeNull()
  })
})

describe('parseAgentMessage', () => {
  it('accepts auth.ok with agent info', () => {
    const msg = {
      type: 'auth.ok',
      info: { agentId: 'a1', hostname: 'mac', os: 'macos', agentVersion: '0.1.0' },
    }
    expect(parseAgentMessage(json(msg))).toEqual(msg)
  })

  it('rejects auth.ok with unknown os', () => {
    const msg = {
      type: 'auth.ok',
      info: { agentId: 'a1', hostname: 'pc', os: 'linux', agentVersion: '0.1.0' },
    }
    expect(parseAgentMessage(json(msg))).toBeNull()
  })

  it('accepts metrics with numeric fields', () => {
    const msg = { type: 'metrics', data: { cpu: 12.5, memUsed: 8e9, memTotal: 16e9, ts: 1 } }
    expect(parseAgentMessage(json(msg))).toEqual(msg)
  })

  it('accepts app.open.result success and each failure reason', () => {
    const msgs = [
      { type: 'app.open.result', reqId: 'r1', ok: true },
      { type: 'app.open.result', reqId: 'r1', ok: false, error: 'not_found' },
      { type: 'app.open.result', reqId: 'r1', ok: false, error: 'launch_failed' },
    ]
    msgs.forEach((msg) => expect(parseAgentMessage(json(msg))).toEqual(msg))
  })

  it('rejects failed app.open.result without error reason', () => {
    expect(parseAgentMessage(json({ type: 'app.open.result', reqId: 'r1', ok: false }))).toBeNull()
  })

  it('accepts apps.list.result, auth.error, app.icon.result and error', () => {
    const msgs = [
      { type: 'apps.list.result', reqId: 'r1', apps: [{ id: 'x', name: 'X' }] },
      { type: 'auth.error', reason: 'invalid_token' },
      { type: 'app.icon.result', reqId: 'r2', png: null },
      { type: 'error', message: 'bad message' },
    ]
    msgs.forEach((msg) => expect(parseAgentMessage(json(msg))).toEqual(msg))
  })

  it('accepts audio.state and audio.mute.result, with an unavailable input', () => {
    const msgs = [
      { type: 'audio.state', state: { outputMuted: false, inputMuted: true } },
      { type: 'audio.state', state: { outputMuted: true, inputMuted: null } },
      { type: 'audio.mute.result', reqId: 'r1', state: { outputMuted: true, inputMuted: false } },
    ]
    msgs.forEach((msg) => expect(parseAgentMessage(json(msg))).toEqual(msg))
  })

  it('rejects audio.state without outputMuted', () => {
    expect(
      parseAgentMessage(json({ type: 'audio.state', state: { inputMuted: false } })),
    ).toBeNull()
  })

  describe('media', () => {
    const media = {
      title: 'Magnética',
      artist: 'BRAZA',
      album: null,
      appName: 'Google Chrome',
      durationSec: 196.06,
      elapsedSec: 3.18,
      elapsedAt: 1_795_000_000_000,
      playing: true,
    }

    it('accepts media.state with artwork, without it, with null artwork and with no media', () => {
      const msgs = [
        { type: 'media.state', media, artwork: { mime: 'image/jpeg', data: '/9j/4AAQ' } },
        { type: 'media.state', media },
        { type: 'media.state', media, artwork: null },
        { type: 'media.state', media: null, artwork: null },
        { type: 'media.command.result', reqId: 'r1', ok: true },
      ]
      msgs.forEach((msg) => expect(parseAgentMessage(json(msg))).toEqual(msg))
    })

    it('keeps an absent artwork distinct from a null one', () => {
      const parsed = parseAgentMessage(json({ type: 'media.state', media }))
      expect(parsed && 'artwork' in parsed).toBe(false)
    })

    it('rejects media without a title or with a negative position', () => {
      expect(
        parseAgentMessage(json({ type: 'media.state', media: { ...media, title: '' } })),
      ).toBeNull()
      expect(
        parseAgentMessage(json({ type: 'media.state', media: { ...media, elapsedSec: -1 } })),
      ).toBeNull()
    })
  })

  describe('claude.usage', () => {
    const usage = {
      today: { tokens: 340_000, percent: 12.4 },
      week: { tokens: 1_200_000, percent: 45 },
    }

    it('accepts a full payload, a hidden card (null) and missing values per period', () => {
      const msgs = [
        { type: 'claude.usage', usage },
        { type: 'claude.usage', usage: null },
        {
          type: 'claude.usage',
          usage: { today: { tokens: 0, percent: null }, week: { tokens: null, percent: 9 } },
        },
      ]
      msgs.forEach((msg) => expect(parseAgentMessage(json(msg))).toEqual(msg))
    })

    it('accepts a percentage above 100', () => {
      const msg = { type: 'claude.usage', usage: { ...usage, week: { tokens: 1, percent: 130 } } }
      expect(parseAgentMessage(json(msg))).toEqual(msg)
    })

    it('rejects negative or fractional tokens', () => {
      const negative = { ...usage, today: { tokens: -1, percent: 1 } }
      const fractional = { ...usage, today: { tokens: 1.5, percent: 1 } }
      expect(parseAgentMessage(json({ type: 'claude.usage', usage: negative }))).toBeNull()
      expect(parseAgentMessage(json({ type: 'claude.usage', usage: fractional }))).toBeNull()
    })

    it('rejects a negative percentage', () => {
      const msg = { type: 'claude.usage', usage: { ...usage, week: { tokens: 1, percent: -1 } } }
      expect(parseAgentMessage(json(msg))).toBeNull()
    })

    it('rejects a message without usage', () => {
      expect(parseAgentMessage(json({ type: 'claude.usage' }))).toBeNull()
    })
  })
})
