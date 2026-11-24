import { loadOrCreateIdentity } from '../identity'
import { pairingPayload, renderPairingQr, resolveHost } from '../pairing'

export type PairDeps = {
  configDir?: string
  /** Address advertised in the QR (default: LAN address). */
  host?: string
  log?: (message: string) => void
  logError?: (message: string) => void
}

/**
 * Prints the pairing QR of the (background) agent without starting a server.
 * Uses the saved port: an agent started with `--port N` needs `start --port N` for its QR.
 */
export const runPair = async ({
  configDir,
  host: hostOverride,
  log = console.log,
  logError = console.error,
}: PairDeps = {}): Promise<number> => {
  try {
    const identity = await loadOrCreateIdentity(configDir ? { dir: configDir } : {})
    const host = resolveHost(hostOverride)
    const qr = await renderPairingQr(pairingPayload(identity, host, identity.port))
    log(`${qr}\nAgent address: ${host}:${identity.port}`)
    return 0
  } catch (error) {
    logError((error as Error).message)
    return 1
  }
}
