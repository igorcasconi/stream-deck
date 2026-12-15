import { open, readdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'

/** Token usage of one Claude Code response, deduplicated by `key`. */
export type UsageEntry = {
  key: string
  ts: number
  input: number
  output: number
  cacheCreation: number
}

export type JsonlLedger = {
  /** Reads the lines appended since the last call; false when there is no transcript at all. */
  refresh: (since: number) => Promise<boolean>
  entries: () => UsageEntry[]
  prune: (before: number) => void
}

export type JsonlLedgerDeps = {
  /** Claude Code transcripts folder. */
  root?: string
  log?: (message: string) => void
}

const NEWLINE = 0x0a

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

const text = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null)

export const parseUsageLine = (line: string): UsageEntry | null => {
  let parsed: unknown
  try {
    parsed = JSON.parse(line)
  } catch {
    return null
  }
  if (!isRecord(parsed) || !isRecord(parsed.message)) return null
  const { usage, id } = parsed.message
  const messageId = text(id)
  const ts = Date.parse(text(parsed.timestamp) ?? '')
  if (!isRecord(usage) || !messageId || !Number.isFinite(ts)) return null
  return {
    // Claude Code writes one line per content block, all with the same ids and usage
    key: `${messageId}:${text(parsed.requestId) ?? ''}`,
    ts,
    input: count(usage.input_tokens),
    output: count(usage.output_tokens),
    cacheCreation: count(usage.cache_creation_input_tokens),
  }
}

const listJsonl = async (root: string): Promise<string[]> => {
  const dirents = await readdir(root, { recursive: true, withFileTypes: true })
  return dirents
    .filter((dirent) => dirent.isFile() && dirent.name.endsWith('.jsonl'))
    .map((dirent) => path.join(dirent.parentPath, dirent.name))
}

/** Bytes of `file` from `start`, cut after the last complete line (null when there is none). */
const readCompleteLines = async (file: string, start: number, end: number) => {
  const handle = await open(file, 'r')
  try {
    const buffer = Buffer.alloc(end - start)
    await handle.read(buffer, 0, buffer.length, start)
    const lastNewline = buffer.lastIndexOf(NEWLINE)
    return lastNewline === -1 ? null : buffer.subarray(0, lastNewline + 1)
  } finally {
    await handle.close()
  }
}

export const createJsonlLedger = ({
  root = path.join(homedir(), '.claude', 'projects'),
  log = console.error,
}: JsonlLedgerDeps = {}): JsonlLedger => {
  // Mutated in place across refreshes: the point is to never re-read what was already read
  const offsets = new Map<string, number>()
  const entries = new Map<string, UsageEntry>()

  const readFile = async (file: string, since: number) => {
    const { mtimeMs, size } = await stat(file)
    if (mtimeMs < since) return
    const known = offsets.get(file) ?? 0
    // Smaller than what was read: truncated or replaced, start over
    const start = size < known ? 0 : known
    if (size === start) return
    const chunk = await readCompleteLines(file, start, size)
    if (!chunk) return
    chunk
      .toString('utf8')
      .split('\n')
      .map(parseUsageLine)
      .forEach((entry) => entry && entries.set(entry.key, entry))
    offsets.set(file, start + chunk.length)
  }

  const refresh = async (since: number) => {
    const files = await listJsonl(root).catch(() => [])
    const present = new Set(files)
    ;[...offsets.keys()]
      .filter((file) => !present.has(file))
      .forEach((file) => offsets.delete(file))
    if (files.length === 0) return false
    for (const file of files) {
      await readFile(file, since).catch((error: Error) => log(`claude usage: ${error.message}`))
    }
    return true
  }

  const prune = (before: number) =>
    entries.forEach((entry, key) => entry.ts < before && entries.delete(key))

  return { refresh, entries: () => [...entries.values()], prune }
}
