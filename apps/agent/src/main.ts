import { runCli, type Handlers } from './cli'
import { runStart } from './commands/start'

const notImplemented = async (): Promise<number> => {
  console.error('Not implemented yet')
  return 1
}

const handlers: Handlers = {
  start: runStart,
  pair: notImplemented,
  install: notImplemented,
  uninstall: notImplemented,
}

process.exitCode = await runCli(process.argv.slice(2), handlers)
