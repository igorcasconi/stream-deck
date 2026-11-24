/** Runs at most `max` tasks at once; the rest wait in FIFO order. */
export const createLimiter = (max: number) => {
  let active = 0
  const waiting: (() => void)[] = []

  const acquire = () =>
    new Promise<void>((resolve) => {
      if (active < max) {
        active += 1
        return resolve()
      }
      waiting.push(resolve)
    })

  // Hands the slot straight to the next waiter instead of freeing it
  const release = () => {
    const next = waiting.shift()
    if (next) return next()
    active -= 1
  }

  return async <T>(task: () => Promise<T>): Promise<T> => {
    await acquire()
    try {
      return await task()
    } finally {
      release()
    }
  }
}
