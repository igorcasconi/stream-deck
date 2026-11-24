import { createLimiter } from '@stream-deck/shared'
import { useEffect, useState } from 'react'
import { createMMKV } from 'react-native-mmkv'
import type { RequestMessage, ResponseFor } from '@/features/connection/connection-manager'
import { connectionManager } from '@/features/connection/connection-manager'
import type { ProfileId } from '@/features/profiles/store'

type IconMessage = Extract<RequestMessage, { type: 'app.icon' }>

export type IconRequest = (
  profileId: ProfileId,
  msg: IconMessage,
) => Promise<Pick<ResponseFor<IconMessage>, 'png'>>

// Own MMKV instance: icons are bulky (~25 KB base64 each) and shouldn't share the profiles file
export const iconStorage = createMMKV({ id: 'app-icons' })

const iconKey = (profileId: ProfileId, appId: string) => `${profileId}:${appId}`

export const readIcon = (profileId: ProfileId, appId: string): string | null =>
  iconStorage.getString(iconKey(profileId, appId)) ?? null

/** Drops every cached icon of a deleted profile (they'd otherwise stay on disk forever). */
export const removeProfileIcons = (profileId: ProfileId) =>
  iconStorage
    .getAllKeys()
    .filter((key) => key.startsWith(iconKey(profileId, '')))
    .forEach((key) => iconStorage.remove(key))

// Picker rows and deck buttons can ask for the same icon at once: share one request
const inflight = new Map<string, Promise<string | null>>()

// A scrolled picker asks for dozens of icons. Send only a few at a time: each request's timeout
// starts when it's sent, and a flood also delays `apps.list` on the agent
const MAX_ICON_REQUESTS = 3
const limitRequests = createLimiter(MAX_ICON_REQUESTS)

const fetchIcon = async (profileId: ProfileId, appId: string, request: IconRequest) => {
  try {
    const { png } = await limitRequests(() => request(profileId, { type: 'app.icon', appId }))
    if (png) iconStorage.set(iconKey(profileId, appId), png)
    return png
  } catch {
    return null
  }
}

/** Cached icon, else asks the agent once. Failures (null) are not cached: retried on next mount. */
export const loadIcon = (
  profileId: ProfileId,
  appId: string,
  request: IconRequest = connectionManager.request,
): Promise<string | null> => {
  const cached = readIcon(profileId, appId)
  if (cached) return Promise.resolve(cached)
  const key = iconKey(profileId, appId)
  const pending = inflight.get(key)
  if (pending) return pending
  const next = fetchIcon(profileId, appId, request).finally(() => inflight.delete(key))
  inflight.set(key, next)
  return next
}

/** Base64 PNG for the app, or null while loading / offline / unavailable. */
export const useAppIcon = (
  profileId: ProfileId,
  appId: string,
  online: boolean,
  request?: IconRequest,
): string | null => {
  const [png, setPng] = useState(() => readIcon(profileId, appId))

  useEffect(() => {
    if (png || !online) return
    let active = true
    loadIcon(profileId, appId, request).then((loaded) => {
      if (active) setPng(loaded)
    })
    return () => {
      active = false
    }
  }, [png, online, profileId, appId, request])

  return png
}
