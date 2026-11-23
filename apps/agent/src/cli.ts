import { parseArgs } from 'node:util'

export type StartCommand = { name: 'start'; port?: number; host?: string }
export type Command = StartCommand | { name: 'pair' | 'install' | 'uninstall' }
type CommandName = Command['name']

export type Handlers = {
  [K in CommandName]: (command: Extract<Command, { name: K }>) => Promise<number>
}

export type ParseResult = { ok: true; command: Command } | { ok: false; error: string }

export const USAGE = `Usage: stream-deck-agent <command>

Commands:
  start [--port N] [--host IP]  Start the agent and show the pairing QR code
  pair                          Show the pairing QR code again
  install                       Start the agent automatically on login
  uninstall                     Remove automatic start`

const SIMPLE_COMMANDS = ['pair', 'install', 'uninstall'] as const

const parsePort = (raw: string): number | null => {
  const port = Number(raw)
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null
}

const parseStart = (args: string[]): ParseResult => {
  const { values } = parseArgs({
    args,
    strict: true,
    options: { port: { type: 'string' }, host: { type: 'string' } },
  })
  const port = values.port === undefined ? undefined : parsePort(values.port)
  if (port === null) return { ok: false, error: `Invalid port: ${values.port}` }
  return {
    ok: true,
    command: {
      name: 'start',
      ...(port !== undefined && { port }),
      ...(values.host !== undefined && { host: values.host }),
    },
  }
}

export const parseCommand = (argv: string[]): ParseResult => {
  const [name, ...rest] = argv
  try {
    if (name === 'start') return parseStart(rest)
    const simple = SIMPLE_COMMANDS.find((command) => command === name)
    if (simple && rest.length === 0) return { ok: true, command: { name: simple } }
    return { ok: false, error: name ? `Unknown command: ${argv.join(' ')}` : 'Missing command' }
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
}

export const runCli = async (
  argv: string[],
  handlers: Handlers,
  log: (message: string) => void = console.error,
): Promise<number> => {
  const parsed = parseCommand(argv)
  if (!parsed.ok) {
    log(`${parsed.error}\n\n${USAGE}`)
    return 1
  }
  const { command } = parsed
  const handler = handlers[command.name] as (command: Command) => Promise<number>
  return handler(command)
}
