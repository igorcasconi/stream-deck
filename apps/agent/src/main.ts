import { runCli, type Handlers } from './cli'

const notImplemented = async (): Promise<number> => {
  console.error('Not implemented yet')
  return 1
}

const handlers: Handlers = {
  start: notImplemented,
  pair: notImplemented,
  install: notImplemented,
  uninstall: notImplemented,
}

process.exitCode = await runCli(process.argv.slice(2), handlers)
