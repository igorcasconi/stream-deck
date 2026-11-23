import type { Catalog } from '../apps/catalog'
import type { Launcher } from '../apps/launcher'
import type { Router } from './router'

export const registerAppHandlers = (
  router: Router,
  { catalog, launcher }: { catalog: Catalog; launcher: Launcher },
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
}
