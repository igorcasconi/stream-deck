import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native'
import type { DeckButton as DeckButtonData, ProfileId } from '@/features/profiles/store'
import type { LaunchStatus, OpenAppRequest } from './use-launch-app'
import { AppIcon } from './app-icon'
import { useLaunchApp } from './use-launch-app'

interface DeckButtonProps {
  profileId: ProfileId
  button: DeckButtonData
  online: boolean
  onEdit: () => void
  onRemove: () => void
  request?: OpenAppRequest
}

const BORDER: Record<LaunchStatus, string> = {
  idle: 'border-neutral-700',
  pending: 'border-blue-500',
  ok: 'border-green-500',
  error: 'border-red-500',
}

// Label anchored to the bottom stays inside the slot; in a short slot the icon spills over the top
const ICON_SIZE = 32

const STATUS_TEXT: Partial<Record<LaunchStatus, string>> = {
  pending: 'Abrindo…',
  ok: 'Aberto',
  error: 'Falha ao abrir',
}

export function DeckButton({
  profileId,
  button,
  online,
  onEdit,
  onRemove,
  request,
}: DeckButtonProps) {
  const { status, launch } = useLaunchApp(profileId, button.appId, request)
  const title = button.label ?? button.appName
  const statusText = STATUS_TEXT[status]

  const openMenu = () =>
    Alert.alert(title, undefined, [
      { text: 'Editar rótulo', onPress: onEdit },
      { text: 'Remover', style: 'destructive', onPress: onRemove },
      { text: 'Cancelar', style: 'cancel' },
    ])

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !online, busy: status === 'pending' }}
      accessibilityValue={statusText ? { text: statusText } : undefined}
      onPress={online ? launch : undefined}
      onLongPress={openMenu}
      className={`flex-1 items-center justify-end gap-1 rounded-xl border-2 bg-neutral-900 p-2 active:bg-neutral-800 ${BORDER[status]} ${online ? '' : 'opacity-40'}`}
    >
      {status === 'pending' ? (
        <View
          style={{ width: ICON_SIZE, height: ICON_SIZE }}
          className="items-center justify-center"
        >
          <ActivityIndicator color="white" />
        </View>
      ) : (
        <AppIcon profileId={profileId} appId={button.appId} name={title} size={ICON_SIZE} />
      )}
      <Text numberOfLines={1} className="text-center text-xs text-neutral-200">
        {title}
      </Text>
    </Pressable>
  )
}
