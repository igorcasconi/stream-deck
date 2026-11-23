import { describe, expect, it, vi } from 'vitest'
import { parseCommand, runCli, type Handlers } from '../src/cli'

describe('parseCommand', () => {
  it('parses start without options', () => {
    expect(parseCommand(['start'])).toEqual({ ok: true, command: { name: 'start' } })
  })

  it('parses start with --port and --host', () => {
    expect(parseCommand(['start', '--port', '5000', '--host', '192.168.0.5'])).toEqual({
      ok: true,
      command: { name: 'start', port: 5000, host: '192.168.0.5' },
    })
  })

  it('parses pair, install and uninstall', () => {
    ;(['pair', 'install', 'uninstall'] as const).forEach((name) =>
      expect(parseCommand([name])).toEqual({ ok: true, command: { name } }),
    )
  })

  it('rejects unknown subcommand, missing subcommand and invalid port', () => {
    ;[['shell'], [], ['start', '--port', 'abc'], ['start', '--port', '70000']].forEach((argv) =>
      expect(parseCommand(argv).ok).toBe(false),
    )
  })

  it('rejects unknown options', () => {
    expect(parseCommand(['start', '--verbose']).ok).toBe(false)
  })
})

describe('runCli', () => {
  const makeHandlers = (): Handlers => ({
    start: vi.fn(async () => 0),
    pair: vi.fn(async () => 0),
    install: vi.fn(async () => 0),
    uninstall: vi.fn(async () => 0),
  })

  it('dispatches to the matching handler and returns its exit code', async () => {
    const handlers = makeHandlers()
    expect(await runCli(['start', '--port', '5000'], handlers, vi.fn())).toBe(0)
    expect(handlers.start).toHaveBeenCalledWith({ name: 'start', port: 5000 })
  })

  it('prints usage and returns 1 for invalid input', async () => {
    const log = vi.fn()
    expect(await runCli(['nope'], makeHandlers(), log)).toBe(1)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('Usage'))
  })
})
