import { describe, expect, it, vi } from 'vitest'
import { resolveMediaControl } from '../../src/media/media-control-bin'

describe('resolveMediaControl', () => {
  it('prefers the Homebrew prefixes even when PATH is minimal', async () => {
    const exists = vi.fn(async (file: string) => file === '/usr/local/bin/media-control')
    await expect(resolveMediaControl('/usr/bin:/bin', exists)).resolves.toBe(
      '/usr/local/bin/media-control',
    )
  })

  it('falls back to PATH and returns null when missing everywhere', async () => {
    const onPath = vi.fn(async (file: string) => file === '/custom/bin/media-control')
    await expect(resolveMediaControl('/custom/bin', onPath)).resolves.toBe(
      '/custom/bin/media-control',
    )
    await expect(resolveMediaControl('/usr/bin', async () => false)).resolves.toBeNull()
  })
})
