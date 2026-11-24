import { describe, expect, it, vi } from 'vitest'
import { createClientGate } from '../src/client-gate'

const setup = () => {
  const stopService = vi.fn()
  const start = vi.fn(() => stopService)
  return { gate: createClientGate(start), start, stopService }
}

describe('createClientGate', () => {
  it('starts the service on the first client and stops it when the last one leaves', () => {
    const { gate, start, stopService } = setup()
    gate.update(1)
    expect(start).toHaveBeenCalledTimes(1)
    gate.update(0)
    expect(stopService).toHaveBeenCalledTimes(1)
  })

  it('does not restart while clients stay connected', () => {
    const { gate, start } = setup()
    gate.update(1)
    gate.update(2)
    gate.update(1)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('stop is idempotent and allows a later restart', () => {
    const { gate, start, stopService } = setup()
    gate.stop()
    gate.update(1)
    gate.stop()
    gate.stop()
    expect(stopService).toHaveBeenCalledTimes(1)
    gate.update(1)
    expect(start).toHaveBeenCalledTimes(2)
  })
})
