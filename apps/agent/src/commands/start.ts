import { hostname } from 'node:os'
import type { AgentMessage, Os } from '@stream-deck/shared'
import { createAudioMonitor } from '../audio/audio-monitor'
import type { Catalog } from '../apps/catalog'
import { createCatalog } from '../apps/catalog'
import { createLauncher } from '../apps/launcher'
import type { StartCommand } from '../cli'
import { createClaudeUsageService } from '../claude/claude-usage-service'
import type { WeeklyUsage } from '../claude/compute-usage'
import { createJsonlLedger } from '../claude/jsonl-ledger'
import { createWeeklySource } from '../claude/weekly-source'
import { createWeeklyStore } from '../claude/weekly-store'
import { createClientGate } from '../client-gate'
import { defaultConfigDir, loadOrCreateIdentity } from '../identity'
import { createMediaWatcher } from '../media/media-watcher'
import { startSampling, type MetricsSource } from '../metrics'
import { pairingPayload, renderPairingQr, resolveHost } from '../pairing'
import {
  platformApps,
  platformControls,
  type PlatformApps,
  type PlatformControls,
} from '../platform'
import { registerAppHandlers, registerControlHandlers } from '../server/handlers'
import { createServer, PortInUseError, type AgentMeta, type Server } from '../server/ws-server'
import { AGENT_VERSION } from '../version'

export const EXIT_PORT_IN_USE = 2

export type StartDeps = {
  configDir?: string
  metricsSource?: MetricsSource
  /** Official weekly Claude usage; defaults to the Keychain token + usage endpoint. */
  claudeWeekly?: () => Promise<WeeklyUsage | null>
  platform?: NodeJS.Platform
  log?: (message: string) => void
  logError?: (message: string) => void
  waitForShutdown?: () => Promise<void>
  apps?: PlatformApps
  controls?: PlatformControls
}

const OS_BY_PLATFORM: Partial<Record<NodeJS.Platform, Os>> = { darwin: 'macos', win32: 'windows' }

const agentMeta = (platform: NodeJS.Platform): AgentMeta => {
  const os = OS_BY_PLATFORM[platform]
  if (!os)
    throw new Error(`Unsupported platform: ${platform}. Only macOS and Windows are supported.`)
  return { hostname: hostname(), os, agentVersion: AGENT_VERSION }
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

// Services that push state to clients. Each runs only while a client is connected, and a
// client that joins later gets the latest state replayed to it alone (it missed the broadcast).
const createLiveServices = (
  broadcast: (message: AgentMessage) => void,
  { volume, mediaBin, claudeProjects }: PlatformControls,
  catalog: Catalog,
  metricsSource: MetricsSource | undefined,
  claudeWeekly: () => Promise<WeeklyUsage | null>,
) => {
  const audio = volume
    ? createAudioMonitor(volume, (state) => broadcast({ type: 'audio.state', state }))
    : null
  const media = mediaBin
    ? createMediaWatcher({
        bin: mediaBin,
        appName: async (bundleId) => (await catalog.find(bundleId))?.name ?? bundleId,
        onChange: broadcast,
      })
    : null
  const claude = claudeProjects
    ? createClaudeUsageService({
        onChange: broadcast,
        ledger: createJsonlLedger({ root: claudeProjects }),
        weekly: claudeWeekly,
      })
    : null
  const gates = [
    createClientGate(() =>
      startSampling((data) => broadcast({ type: 'metrics', data }), metricsSource),
    ),
    ...(audio ? [createClientGate(audio.start)] : []),
    ...(media ? [createClientGate(media.start)] : []),
    ...(claude ? [createClientGate(claude.start)] : []),
  ]
  const replay = (send: (message: AgentMessage) => void) => {
    const state = audio?.snapshot()
    if (state) send({ type: 'audio.state', state })
    if (media) send(media.snapshot())
    const usage = claude?.snapshot()
    if (usage) send(usage)
  }

  return {
    audio,
    media,
    replay,
    onClientCountChange: (count: number) => gates.forEach((gate) => gate.update(count)),
    stop: () => gates.forEach((gate) => gate.stop()),
  }
}

const registerPlatformApps = (server: Server, apps: PlatformApps, catalog: Catalog) => {
  registerAppHandlers(server.router, {
    catalog,
    launcher: createLauncher(catalog, apps.launch),
    icon: apps.icon,
  })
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
    const apps = deps.apps ?? platformApps(platform)
    const catalog = createCatalog(apps.listApps)
    const controls = deps.controls ?? (await platformControls(platform))
    if (platform === 'darwin' && !controls.mediaBin)
      logError('media-control not found: now playing is disabled (brew install media-control)')
    const services = createLiveServices(
      (message) => server.broadcast(message),
      controls,
      catalog,
      deps.metricsSource,
      deps.claudeWeekly ??
        createWeeklySource({ store: createWeeklyStore(deps.configDir ?? defaultConfigDir()) }),
    )
    // Bind all interfaces; `host` is only the address advertised in the QR
    const server = await createServer({
      port: command.port ?? identity.port,
      identity,
      agent,
      onClientCountChange: services.onClientCountChange,
      onClientAuthenticated: services.replay,
    })
    registerPlatformApps(server, apps, catalog)
    registerControlHandlers(server.router, { audio: services.audio, media: services.media })
    const qr = await renderPairingQr(pairingPayload(identity, host, server.port))
    log(`${qr}\nAgent listening on ${host}:${server.port}`)
    await waitForShutdown()
    services.stop()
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
