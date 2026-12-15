import { appendFile, mkdir, mkdtemp, rm, truncate, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createJsonlLedger, parseUsageLine } from '../../src/claude/jsonl-ledger'

const TS = '2026-12-15T19:59:15.758Z'
const TS_MS = Date.parse(TS)

type LineOptions = { id?: string; requestId?: string; ts?: string; input?: number }

const line = ({ id = 'msg_1', requestId = 'req_1', ts = TS, input = 2 }: LineOptions = {}) =>
  JSON.stringify({
    type: 'assistant',
    requestId,
    timestamp: ts,
    message: {
      id,
      model: 'claude-opus-5-5',
      usage: {
        input_tokens: input,
        output_tokens: 333,
        cache_creation_input_tokens: 31_100,
        cache_read_input_tokens: 41_521,
      },
    },
  }) + '\n'

describe('parseUsageLine', () => {
  it('reads the usage of an assistant line, keyed by message id and request id', () => {
    expect(parseUsageLine(line())).toEqual({
      key: 'msg_1:req_1',
      ts: TS_MS,
      input: 2,
      output: 333,
      cacheCreation: 31_100,
    })
  })

  it('keys by message id alone when the request id is missing', () => {
    const raw = JSON.parse(line()) as Record<string, unknown>
    delete raw.requestId
    expect(parseUsageLine(JSON.stringify(raw))?.key).toBe('msg_1:')
  })

  it('ignores lines without usage, without message id, or that are not JSON', () => {
    const noUsage = JSON.stringify({ type: 'user', timestamp: TS, message: { content: 'hi' } })
    const noId = JSON.stringify({
      type: 'assistant',
      timestamp: TS,
      message: { usage: { input_tokens: 1 } },
    })
    expect(parseUsageLine(noUsage)).toBeNull()
    expect(parseUsageLine(noId)).toBeNull()
    expect(parseUsageLine('{"type":"assistant"')).toBeNull()
  })
})

describe('createJsonlLedger', () => {
  let root: string
  let session: string

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'jsonl-ledger-test-'))
    session = path.join(root, '-Users-me-project')
    await mkdir(session)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  const keys = (ledger: ReturnType<typeof createJsonlLedger>) =>
    ledger
      .entries()
      .map((entry) => entry.key)
      .sort()

  it('returns false when the root does not exist', async () => {
    const ledger = createJsonlLedger({ root: path.join(root, 'missing') })
    expect(await ledger.refresh(0)).toBe(false)
    expect(ledger.entries()).toEqual([])
  })

  it('returns false when there is no jsonl file', async () => {
    await writeFile(path.join(session, 'notes.txt'), 'x')
    expect(await createJsonlLedger({ root }).refresh(0)).toBe(false)
  })

  it('counts a message written on several lines once', async () => {
    await writeFile(path.join(session, 'a.jsonl'), line() + line() + line())
    const ledger = createJsonlLedger({ root })
    expect(await ledger.refresh(0)).toBe(true)
    expect(ledger.entries()).toHaveLength(1)
  })

  it('reads subagent transcripts nested under the session folder', async () => {
    const subagents = path.join(session, 'sess-1', 'subagents')
    await mkdir(subagents, { recursive: true })
    await writeFile(path.join(session, 'sess-1.jsonl'), line({ id: 'main' }))
    await writeFile(path.join(subagents, 'agent-x.jsonl'), line({ id: 'sub' }))
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['main:req_1', 'sub:req_1'])
  })

  it('skips files last modified before the window start', async () => {
    const file = path.join(session, 'old.jsonl')
    await writeFile(file, line({ id: 'old' }))
    const old = new Date('2026-01-01T00:00:00Z')
    await utimes(file, old, old)
    const ledger = createJsonlLedger({ root })
    expect(await ledger.refresh(Date.parse('2026-12-01T00:00:00Z'))).toBe(true)
    expect(ledger.entries()).toEqual([])
  })

  it('reads only the lines appended since the last refresh', async () => {
    const file = path.join(session, 'a.jsonl')
    await writeFile(file, line({ id: 'first' }))
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    ledger.prune(Number.MAX_SAFE_INTEGER) // forget it: a re-read would bring it back
    await appendFile(file, line({ id: 'second' }))
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['second:req_1'])
  })

  it('leaves a partial last line for the next refresh', async () => {
    const file = path.join(session, 'a.jsonl')
    const partial = line({ id: 'second' })
    await writeFile(file, line({ id: 'first' }) + partial.slice(0, 20))
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['first:req_1'])
    await appendFile(file, partial.slice(20))
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['first:req_1', 'second:req_1'])
  })

  it('reads a truncated file again from the start', async () => {
    const file = path.join(session, 'a.jsonl')
    await writeFile(file, line({ id: 'first' }) + line({ id: 'second' }))
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    ledger.prune(Number.MAX_SAFE_INTEGER)
    await truncate(file, 0)
    await writeFile(file, line({ id: 'third' }))
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['third:req_1'])
  })

  it('forgets the offset of a removed file', async () => {
    const file = path.join(session, 'a.jsonl')
    await writeFile(file, line({ id: 'first' }) + line({ id: 'second' }))
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    ledger.prune(Number.MAX_SAFE_INTEGER)
    await rm(file)
    await writeFile(path.join(session, 'b.jsonl'), line({ id: 'other' }))
    await ledger.refresh(0)
    // Longer than the old file: a stale offset would skip its first lines instead of resetting
    await writeFile(file, ['a1', 'a2', 'a3'].map((id) => line({ id })).join(''))
    await ledger.refresh(0)
    expect(keys(ledger)).toEqual(['a1:req_1', 'a2:req_1', 'a3:req_1', 'other:req_1'])
  })

  it('prunes entries older than the given time', async () => {
    await writeFile(
      path.join(session, 'a.jsonl'),
      line({ id: 'old', ts: '2026-12-01T00:00:00Z' }) + line({ id: 'new' }),
    )
    const ledger = createJsonlLedger({ root })
    await ledger.refresh(0)
    ledger.prune(Date.parse('2026-12-10T00:00:00Z'))
    expect(keys(ledger)).toEqual(['new:req_1'])
  })
})
