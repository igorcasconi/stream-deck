import type { LaunchResult } from '../platform/mac/launch'
import type { Catalog } from './catalog'

export type OpenResult = LaunchResult | { ok: false; error: 'not_found' }

export type Launcher = { open: (id: string) => Promise<OpenResult> }

// Only ids present in the catalog may be launched (allowlist)
export const createLauncher = (
  catalog: Catalog,
  launch: (id: string) => Promise<LaunchResult>,
): Launcher => ({
  open: async (id) => {
    // Ensures the allowlist is loaded even if the client never sent apps.list (e.g. agent restart)
    await catalog.list()
    if (!catalog.get(id)) return { ok: false, error: 'not_found' }
    return launch(id)
  },
})
