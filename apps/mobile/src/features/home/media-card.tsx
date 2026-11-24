import type { MediaCommand } from '@stream-deck/shared'
import type { AndroidSymbol } from 'expo-symbols'
import { SymbolView } from 'expo-symbols'
import { useMemo } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import type { MediaView } from '@/features/connection/store'
import { useConnectionStatus, useMediaState } from '@/features/connection/use-connection'
import type { ProfileId } from '@/features/profiles/store'
import { formatTrackTime } from './track-time'
import { useMediaCommand } from './use-media-command'
import { useProgress } from './use-progress'

const COVER_SIZE = 80

function Cover({ media }: { media: MediaView | null }) {
  const artwork = media?.artwork
  // Building the data URI is not free: only redo it when the artwork changes
  const source = useMemo(
    () => artwork && { uri: `data:${artwork.mime};base64,${artwork.data}` },
    [artwork],
  )
  const box = { width: COVER_SIZE, height: COVER_SIZE }

  if (source) {
    return (
      <Image
        testID="media-cover"
        accessibilityIgnoresInvertColors
        source={source}
        style={box}
        className="rounded-xl"
      />
    )
  }
  return (
    <View
      testID="media-cover-generic"
      style={box}
      className="items-center justify-center rounded-xl bg-neutral-800"
    >
      <SymbolView name={{ android: 'music_note' }} size={32} tintColor="#a3a3a3" />
    </View>
  )
}

function ProgressBar({ media }: { media: MediaView }) {
  const progress = useProgress(media)
  if (!progress) return null
  const ratio = progress.durationSec > 0 ? progress.elapsedSec / progress.durationSec : 0

  return (
    <View className="gap-1">
      <View className="h-1 overflow-hidden rounded-full bg-neutral-700">
        <View
          testID="media-progress"
          style={{ width: `${ratio * 100}%` }}
          className="h-full bg-white"
        />
      </View>
      <View className="flex-row justify-between">
        <Text className="text-xs text-neutral-400">{formatTrackTime(progress.elapsedSec)}</Text>
        <Text className="text-xs text-neutral-400">{formatTrackTime(progress.durationSec)}</Text>
      </View>
    </View>
  )
}

interface ControlProps {
  icon: AndroidSymbol
  label: string
  disabled: boolean
  onPress: () => void
}

function Control({ icon, label, disabled, onPress }: ControlProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ opacity: disabled ? 0.3 : 1 }}
      className="h-12 w-12 items-center justify-center rounded-full active:bg-neutral-700"
    >
      <SymbolView name={{ android: icon }} size={32} tintColor="#ffffff" />
    </Pressable>
  )
}

export function MediaCard({ profileId }: { profileId: ProfileId }) {
  const online = useConnectionStatus(profileId) === 'online'
  const media = useMediaState(profileId)
  const send = useMediaCommand(profileId)
  const disabled = !online || !media
  const press = (command: MediaCommand) => () => send(command)
  const subtitle = media && [media.artist, media.appName].filter(Boolean).join(' · ')

  return (
    <View className="flex-row items-center gap-4 rounded-2xl bg-neutral-900 p-3">
      <Cover media={media} />
      <View className="flex-1 gap-1">
        <Text numberOfLines={1} className="text-base font-bold text-white">
          {media?.title ?? 'Nada tocando'}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} className="text-sm text-neutral-400">
            {subtitle}
          </Text>
        ) : null}
        {media ? <ProgressBar media={media} /> : null}
      </View>
      <View className="flex-row items-center gap-2">
        <Control
          icon="skip_previous"
          label="Faixa anterior"
          disabled={disabled}
          onPress={press('previous')}
        />
        <Control
          icon={media?.playing ? 'pause' : 'play_arrow'}
          label={media?.playing ? 'Pausar' : 'Tocar'}
          disabled={disabled}
          onPress={press('toggle')}
        />
        <Control
          icon="skip_next"
          label="Próxima faixa"
          disabled={disabled}
          onPress={press('next')}
        />
      </View>
    </View>
  )
}
