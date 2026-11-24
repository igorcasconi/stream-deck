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
})
