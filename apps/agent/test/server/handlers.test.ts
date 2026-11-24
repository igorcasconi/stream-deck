import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCatalog } from '../../src/apps/catalog'
import { createLauncher } from '../../src/apps/launcher'
import type { Identity } from '../../src/identity'
import type { LaunchResult } from '../../src/platform/mac/launch'
import { registerAppHandlers } from '../../src/server/handlers'
import { createServer, type Server } from '../../src/server/ws-server'
import { connect, type TestClient } from './client'

const identity: Identity = { agentId: 'agent-1', token: 'secret-token-value', port: 0 }
const agent = { hostname: 'test-host', os: 'macos', agentVersion: '0.1.0' } as const
const apps = [
  { id: 'com.apple.Notes', name: 'Notes' },
  { id: 'com.apple.Safari', name: 'Safari' },
]

describe('app handlers', () => {
  const servers: Server[] = []
  const clients: TestClient[] = []

  const setup = async (launchResult: LaunchResult = { ok: true }) => {
    const listApps = vi.fn().mockResolvedValue(apps)
    const launch = vi.fn().mockResolvedValue(launchResult)
    const icon = vi.fn().mockResolvedValue('iVBORw0KGgo=')
    const catalog = createCatalog(listApps)
    const server = await createServer({ port: 0, host: '127.0.0.1', identity, agent })
    registerAppHandlers(server.router, {
      catalog,
      launcher: createLauncher(catalog, launch),
      icon,
    })
    servers.push(server)

    const client = await connect(server.port)
    clients.push(client)
    client.auth(identity.token)
    await client.next()
    return { client, listApps, launch, icon }
  }

  afterEach(async () => {
    clients.splice(0).forEach((client) => client.socket.terminate())
    await Promise.all(servers.splice(0).map((server) => server.close()))
  })

  it('apps.list returns the catalog', async () => {
    const { client } = await setup()

    client.send({ type: 'apps.list', reqId: 'r1' })

    await expect(client.next()).resolves.toEqual({ type: 'apps.list.result', reqId: 'r1', apps })
  })

  it('app.open launches a listed app', async () => {
    const { client, launch } = await setup()

    client.send({ type: 'app.open', reqId: 'r2', appId: 'com.apple.Safari' })

    await expect(client.next()).resolves.toEqual({ type: 'app.open.result', reqId: 'r2', ok: true })
    expect(launch).toHaveBeenCalledExactlyOnceWith('com.apple.Safari')
  })

  it('app.open works without a prior apps.list (allowlist loaded on demand)', async () => {
    const { client, listApps } = await setup()

    client.send({ type: 'app.open', reqId: 'r3', appId: 'com.apple.Notes' })

    await expect(client.next()).resolves.toMatchObject({ ok: true })
    expect(listApps).toHaveBeenCalledOnce()
  })

  it('app.open of an unknown id replies not_found without launching', async () => {
    const { client, launch } = await setup()

    client.send({ type: 'app.open', reqId: 'r4', appId: 'com.example.Evil' })

    await expect(client.next()).resolves.toEqual({
      type: 'app.open.result',
      reqId: 'r4',
      ok: false,
      error: 'not_found',
    })
    expect(launch).not.toHaveBeenCalled()
  })

  it('app.open forwards launch_failed from the platform', async () => {
    const { client } = await setup({ ok: false, error: 'launch_failed' })

    client.send({ type: 'app.open', reqId: 'r5', appId: 'com.apple.Safari' })

    await expect(client.next()).resolves.toEqual({
      type: 'app.open.result',
      reqId: 'r5',
      ok: false,
      error: 'launch_failed',
    })
  })

  it('app.icon returns the PNG of a listed app (catalog loaded on demand)', async () => {
    const { client, icon, listApps } = await setup()

    client.send({ type: 'app.icon', reqId: 'r6', appId: 'com.apple.Notes' })

    await expect(client.next()).resolves.toEqual({
      type: 'app.icon.result',
      reqId: 'r6',
      png: 'iVBORw0KGgo=',
    })
    expect(icon).toHaveBeenCalledExactlyOnceWith('com.apple.Notes')
    expect(listApps).toHaveBeenCalledOnce()
  })

  it('app.icon of an unknown id replies null without extracting', async () => {
    const { client, icon } = await setup()

    client.send({ type: 'app.icon', reqId: 'r7', appId: 'com.example.Evil' })

    await expect(client.next()).resolves.toEqual({
      type: 'app.icon.result',
      reqId: 'r7',
      png: null,
    })
    expect(icon).not.toHaveBeenCalled()
  })

  it('app.icon forwards a failed extraction as null', async () => {
    const { client, icon } = await setup()
    icon.mockResolvedValue(null)

    client.send({ type: 'app.icon', reqId: 'r8', appId: 'com.apple.Safari' })

    await expect(client.next()).resolves.toMatchObject({ png: null })
  })
})
