import { execFile as execFileCb } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { createLimiter } from '@stream-deck/shared'
import { configDir } from '../../identity'

export const ICON_SIZE = 128

// Each extraction spawns osascript (~0.1 s alone, seconds when dozens run at once):
// cap them so a scrolling picker can't saturate the machine
const EXTRACT_CONCURRENCY = 3
const limitExtraction = createLimiter(EXTRACT_CONCURRENCY)

// Renders the app's icon (Finder's, so it also covers apps whose icon lives in Assets.car)
// into a 128px bitmap and prints it as base64 PNG; prints nothing for an unknown bundle id.
export const ICON_SCRIPT = `ObjC.import('AppKit')
function run(argv) {
  const size = ${ICON_SIZE}
  const workspace = $.NSWorkspace.sharedWorkspace
  const url = workspace.URLForApplicationWithBundleIdentifier(argv[0])
  if (url.isNil()) return ''
  const icon = workspace.iconForFile(url.path)
  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, size, size, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0)
  $.NSGraphicsContext.saveGraphicsState
  $.NSGraphicsContext.setCurrentContext($.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep))
  icon.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, size, size), $.NSZeroRect, $.NSCompositingOperationCopy, 1)
  $.NSGraphicsContext.restoreGraphicsState
  const png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $())
  return png.base64EncodedStringWithOptions(0).js
}`

export type IconMacDeps = {
  execFile?: (file: string, args: readonly string[]) => Promise<{ stdout: string }>
  /** PNGs cached here, one file per bundle id. */
  cacheDir?: string
}

const defaultCacheDir = () =>
  path.join(configDir({ platform: 'darwin', env: process.env, home: homedir() }), 'icons')

const cacheFile = (dir: string, bundleId: string) =>
  path.join(dir, `${encodeURIComponent(bundleId)}.png`)

const readCached = async (file: string): Promise<string | null> => {
  try {
    return (await readFile(file)).toString('base64')
  } catch {
    return null
  }
}

const extract = async (execFile: NonNullable<IconMacDeps['execFile']>, bundleId: string) => {
  try {
    const { stdout } = await execFile('osascript', [
      '-l',
      'JavaScript',
      '-e',
      ICON_SCRIPT,
      bundleId,
    ])
    return stdout.trim() || null
  } catch {
    return null
  }
}

/** Base64 PNG of the app icon, or null when it can't be extracted (failures are not cached). */
export const iconMac = async (
  bundleId: string,
  { execFile = promisify(execFileCb), cacheDir = defaultCacheDir() }: IconMacDeps = {},
): Promise<string | null> => {
  const file = cacheFile(cacheDir, bundleId)
  const cached = await readCached(file)
  if (cached) return cached
  const png = await limitExtraction(() => extract(execFile, bundleId))
  if (!png) return null
  await mkdir(cacheDir, { recursive: true })
  await writeFile(file, Buffer.from(png, 'base64'))
  return png
}
