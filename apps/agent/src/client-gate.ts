/** Runs a service only while at least one authenticated client is connected. */
export const createClientGate = (start: () => () => void) => {
  let stopService: (() => void) | null = null
  const stop = () => {
    stopService?.()
    stopService = null
  }
  const update = (clientCount: number) => {
    if (clientCount === 0) return stop()
    stopService ??= start()
  }
  return { update, stop }
}
