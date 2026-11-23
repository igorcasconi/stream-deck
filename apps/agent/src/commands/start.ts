import { hostname } from 'node:os'
import QRCode from 'qrcode'
import {
  encodePairing,
  pairingSchema,
  PROTOCOL_VERSION,
  type Metrics,
  type Os,
} from '@stream-deck/shared'
import { createCatalog } from '../apps/catalog'
import { createLauncher } from '../apps/launcher'
import type { StartCommand } from '../cli'
import { loadOrCreateIdentity, type Identity } from '../identity'
import { startSampling, type MetricsSource } from '../metrics'
import { pickLanAddress } from '../network'
import { platformApps, type PlatformApps } from '../platform'
import { registerAppHandlers } from '../server/handlers'
import { createServer, PortInUseError, type AgentMeta, type Server } from '../server/ws-server'
import { AGENT_VERSION } from '../version'

export const EXIT_PORT_IN_USE = 2

export type StartDeps = {
  configDir?: string
  metricsSource?: MetricsSource
  platform?: NodeJS.Platform
  log?: (message: string) => void
  logError?: (message: string) => void
  waitForShutdown?: () => Promise<void>
  apps?: PlatformApps
}

const OS_BY_PLATFORM: Partial<Record<NodeJS.Platform, Os>> = { darwin: 'macos', win32: 'windows' }

const agentMeta = (platform: NodeJS.Platform): AgentMeta => {
  const os = OS_BY_PLATFORM[platform]
  if (!os)
    throw new Error(`Unsupported platform: ${platform}. Only macOS and Windows are supported.`)
  return { hostname: hostname(), os, agentVersion: AGENT_VERSION }
}

const resolveHost = (override?: string): string => {
  const host = pickLanAddress(override)
  if (!pairingSchema.shape.h.safeParse(host).success) {
    throw new Error(`Invalid --host: ${host}. Use an IPv4 address.`)
  }
  return host
}

const waitForSignal = (): Promise<void> =>
  new Promise((resolve) => {
    const onSignal = () => {
      process.off('SIGINT', onSignal)
      process.off('SIGTERM', onSignal)
      resolve()
    }
    process.on('SIGINT', onSignal)
    process.on('SIGTERM', onSignal)
  })

// Runs the sampler only while at least one authenticated client is connected
const createMetricsGate = (onSample: (metrics: Metrics) => void, source?: MetricsSource) => {
  let stopSampling: (() => void) | null = null
  const stop = () => {
    stopSampling?.()
    stopSampling = null
  }
  const update = (clientCount: number) => {
    if (clientCount === 0) return stop()
    stopSampling ??= startSampling(onSample, source)
  }
  return { update, stop }
}

const registerPlatformApps = (server: Server, apps: PlatformApps) => {
  const catalog = createCatalog(apps.listApps)
  registerAppHandlers(server.router, { catalog, launcher: createLauncher(catalog, apps.launch) })
}

const renderPairing = async (identity: Identity, host: string, port: number): Promise<string> => {
  const payload = encodePairing({
    v: PROTOCOL_VERSION,
    id: identity.agentId,
    h: host,
    p: port,
    t: identity.token,
  })
  const qr = await QRCode.toString(payload, { type: 'terminal', small: true })
  return `Scan this QR code with the Stream Deck app:\n\n${qr}\nAgent listening on ${host}:${port}`
}

export const runStart = async (command: StartCommand, deps: StartDeps = {}): Promise<number> => {
  const {
    platform = process.platform,
    log = console.log,
    logError = console.error,
    waitForShutdown = waitForSignal,
  } = deps
  try {
    const agent = agentMeta(platform)
    const identity = await loadOrCreateIdentity(deps.configDir ? { dir: deps.configDir } : {})
    const host = resolveHost(command.host)
    const metrics = createMetricsGate(
      (data) => server.broadcast({ type: 'metrics', data }),
      deps.metricsSource,
    )
    // Bind all interfaces; `host` is only the address advertised in the QR
    const server = await createServer({
      port: command.port ?? identity.port,
      identity,
      agent,
      onClientCountChange: metrics.update,
    })
    registerPlatformApps(server, deps.apps ?? platformApps(platform))
    log(await renderPairing(identity, host, server.port))
    await waitForShutdown()
    metrics.stop()
    await server.close()
    return 0
  } catch (error) {
    if (error instanceof PortInUseError) {
      logError(`${error.message}. Stop the other process or pick another port with --port <N>.`)
      return EXIT_PORT_IN_USE
    }
    logError((error as Error).message)
    return 1
  }
}
