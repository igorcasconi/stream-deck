import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createWeeklyStore } from '../../src/claude/weekly-store'

const usage = {
  utilization: 9,
  resetsAt: Date.parse('2026-12-20T21:00:01.001Z'),
  windowStartedAt: Date.parse('2026-12-13T21:00:01.001Z'),
}

describe('createWeeklyStore', () => {
  let dir: string
  const file = () => path.join(dir, 'claude-weekly.json')

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'weekly-store-test-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('loads what it saved, with only the usage numbers, readable by the owner only', async () => {
    const store = createWeeklyStore(dir)
    await store.save(usage)
    await expect(store.load()).resolves.toEqual(usage)
    expect(JSON.parse(await readFile(file(), 'utf8'))).toEqual(usage)
    expect((await stat(file())).mode & 0o777).toBe(0o600)
  })

  it('keeps a null window start', async () => {
    const store = createWeeklyStore(dir)
    await store.save({ ...usage, windowStartedAt: null })
    await expect(store.load()).resolves.toEqual({ ...usage, windowStartedAt: null })
  })

  it('creates the config folder when missing', async () => {
    const store = createWeeklyStore(path.join(dir, 'nested'))
    await store.save(usage)
    await expect(store.load()).resolves.toEqual(usage)
  })

  it('loads null from a missing or invalid file', async () => {
    const store = createWeeklyStore(dir)
    await expect(store.load()).resolves.toBeNull()
    await writeFile(file(), 'not json')
    await expect(store.load()).resolves.toBeNull()
    await writeFile(file(), JSON.stringify({ utilization: '9', resetsAt: 1 }))
    await expect(store.load()).resolves.toBeNull()
  })
})
