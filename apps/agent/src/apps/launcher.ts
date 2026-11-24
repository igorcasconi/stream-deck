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
    if (!(await catalog.find(id))) return { ok: false, error: 'not_found' }
    return launch(id)
  },
})
