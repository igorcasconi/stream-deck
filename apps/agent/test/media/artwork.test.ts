import { writeFile } from 'node:fs/promises'
import { describe, expect, it, vi } from 'vitest'
import { MAX_ARTWORK_CHARS, shrinkArtwork } from '../../src/media/artwork'

describe('shrinkArtwork', () => {
  it('passes small artwork through untouched', async () => {
    const execFile = vi.fn()
    const artwork = { mime: 'image/png', data: 'iVBOR' }
    await expect(shrinkArtwork(artwork, execFile)).resolves.toBe(artwork)
    expect(execFile).not.toHaveBeenCalled()
  })

  it('downscales oversized artwork to a 256 px JPEG with sips', async () => {
    // Fake sips: writes a tiny "JPEG" to the --out path
    const execFile = vi.fn(async (_file: string, args: readonly string[]) => {
      await writeFile(args.at(-1) ?? '', Buffer.from('jpeg'))
    })
    const big = { mime: 'image/png', data: 'A'.repeat(MAX_ARTWORK_CHARS + 4) }
    await expect(shrinkArtwork(big, execFile)).resolves.toEqual({
      mime: 'image/jpeg',
      data: Buffer.from('jpeg').toString('base64'),
    })
    const [file, args] = execFile.mock.calls[0] ?? []
    expect(file).toBe('sips')
    expect(args?.slice(0, 4)).toEqual(['-Z', '256', '-s', 'format'])
  })
})
