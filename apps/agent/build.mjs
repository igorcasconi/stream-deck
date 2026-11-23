import { createRequire, isBuiltin } from 'node:module'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)

// esbuild auto-enables Yarn PnP when any ancestor dir holds a `.pnp.cjs` (e.g. a stray one in
// $HOME), which then rejects every npm-installed package. Resolve bare specifiers with Node's
// resolver instead; unresolvable ones (e.g. ws optional deps) fall through to esbuild.
const nodeModulesResolution = {
  name: 'node-modules-resolution',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^[^./]/ }, ({ path, resolveDir }) => {
      if (isBuiltin(path)) return { path, external: true }
      try {
        return { path: require.resolve(path, { paths: [resolveDir] }) }
      } catch {
        return undefined
      }
    })
  },
}

await build({
  entryPoints: ['src/main.ts'],
  outfile: 'dist/agent.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  // Bundled CJS deps (ws, qrcode, systeminformation) call require() for Node builtins
  banner: {
    js: [
      '#!/usr/bin/env node',
      "import { createRequire as __createRequire } from 'node:module'",
      'const require = __createRequire(import.meta.url)',
    ].join('\n'),
  },
  plugins: [nodeModulesResolution],
  logLevel: 'info',
})
