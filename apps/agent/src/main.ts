import { runCli, type Handlers } from './cli'
import { runInstall } from './commands/install'
import { runPair } from './commands/pair'
import { runStart } from './commands/start'
import { runUninstall } from './commands/uninstall'

const handlers: Handlers = {
  start: runStart,
  pair: () => runPair(),
  install: () => runInstall(),
  uninstall: () => runUninstall(),
}

process.exitCode = await runCli(process.argv.slice(2), handlers)
