import { useMemo } from 'react'
import { Image, Text, View } from 'react-native'
import { useConnectionStatus } from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import type { IconRequest } from './icon-cache'
import { useAppIcon } from './icon-cache'

interface AppIconProps {
  profileId: ProfileId
  appId: string
  /** Shown as the generic icon's letter when the real icon is unavailable. */
  name: string
  size: number
  request?: IconRequest
}

export function AppIcon({ profileId, appId, name, size, request }: AppIconProps) {
  const status = useConnectionStatus(profileId)
  const png = useAppIcon(profileId, appId, status === 'online', request)
  const box = { width: size, height: size }
  // Building the ~25 KB data URI is not free: only redo it when the icon changes
  const source = useMemo(() => png && { uri: `data:image/png;base64,${png}` }, [png])

  if (source) {
    return (
      <Image testID="app-icon-image" accessibilityIgnoresInvertColors source={source} style={box} />
    )
  }

  return (
    <View
      testID="app-icon-generic"
      style={box}
      className="items-center justify-center rounded-lg bg-neutral-700"
    >
      <Text style={{ fontSize: size * 0.4 }} className="font-bold text-white">
        {name.charAt(0).toUpperCase()}
      </Text>
    </View>
  )
}
