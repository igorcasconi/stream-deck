import type { Catalog } from '../apps/catalog'
import type { Launcher } from '../apps/launcher'
import type { Router } from './router'

export type AppHandlerDeps = {
  catalog: Catalog
  launcher: Launcher
  /** Base64 PNG of an app icon, or null when it can't be extracted. */
  icon: (id: string) => Promise<string | null>
}

export const registerAppHandlers = (
  router: Router,
  { catalog, launcher, icon }: AppHandlerDeps,
): void => {
  router.register('apps.list', async ({ reqId }) => ({
    type: 'apps.list.result',
    reqId,
    apps: await catalog.list(),
  }))

  router.register('app.open', async ({ reqId, appId }) => {
    const result = await launcher.open(appId)
    if (result.ok) return { type: 'app.open.result', reqId, ok: true }
    return { type: 'app.open.result', reqId, ok: false, error: result.error }
  })

  // Same allowlist as app.open: never touch apps outside the catalog
  router.register('app.icon', async ({ reqId, appId }) => {
    const png = (await catalog.find(appId)) ? await icon(appId) : null
    return { type: 'app.icon.result', reqId, png }
  })
}
