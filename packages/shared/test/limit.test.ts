import { describe, expect, it } from 'vitest'
import { createLimiter } from '../src/limit'

const deferred = () => {
  let resolve = () => {}
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe('createLimiter', () => {
  it('runs at most `max` tasks at once, in FIFO order', async () => {
    const limit = createLimiter(2)
    const first = deferred()
    const second = deferred()
    const third = deferred()
    const gates = [first, second, third]
    const started: number[] = []
    const runs = gates.map((gate, i) =>
      limit(async () => {
        started.push(i)
        await gate.promise
        return i
      }),
    )

    await Promise.resolve()
    expect(started).toEqual([0, 1])

    first.resolve()
    await Promise.race(runs)
    await Promise.resolve()
    expect(started).toEqual([0, 1, 2])

    second.resolve()
    third.resolve()
    await expect(Promise.all(runs)).resolves.toEqual([0, 1, 2])
  })

  it('frees the slot when a task fails', async () => {
    const limit = createLimiter(1)
    await expect(limit(() => Promise.reject(new Error('boom')))).rejects.toThrow('boom')
    await expect(limit(async () => 'next')).resolves.toBe('next')
  })
})
