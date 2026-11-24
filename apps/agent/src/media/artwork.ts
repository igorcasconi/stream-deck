import { execFile as execFileCb } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Artwork } from '@stream-deck/shared'

/** Base64 length above which artwork is downscaled, keeping `media.state` ≤ ~100 KB (~75 KB image). */
export const MAX_ARTWORK_CHARS = 100_000
const MAX_ARTWORK_PX = 256

type ExecFile = (file: string, args: readonly string[]) => Promise<unknown>

/** Downscales oversized artwork with `sips`; small artwork (the usual case) passes through. */
export const shrinkArtwork = async (
  artwork: Artwork,
  execFile: ExecFile = promisify(execFileCb),
): Promise<Artwork> => {
  if (artwork.data.length <= MAX_ARTWORK_CHARS) return artwork
  const dir = await mkdtemp(path.join(tmpdir(), 'stream-deck-artwork-'))
  try {
    const input = path.join(dir, 'in')
    const output = path.join(dir, 'out.jpg')
    await writeFile(input, Buffer.from(artwork.data, 'base64'))
    await execFile('sips', [
      '-Z',
      String(MAX_ARTWORK_PX),
      '-s',
      'format',
      'jpeg',
      input,
      '--out',
      output,
    ])
    return { mime: 'image/jpeg', data: (await readFile(output)).toString('base64') }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
