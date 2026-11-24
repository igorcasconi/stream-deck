import type { AudioTarget } from '@stream-deck/shared'
import { NotificationFeedbackType, notificationAsync } from 'expo-haptics'
import { useCallback, useRef, useState } from 'react'
import type { RequestMessage, ResponseFor } from '@/features/connection/connection-manager'
import { connectionManager } from '@/features/connection/connection-manager'
import { useConnectionStore } from '@/features/connection/store'
import type { ProfileId } from '@/features/profiles/store'

type MuteMessage = Extract<RequestMessage, { type: 'audio.mute' }>

export type MuteRequest = (
  profileId: ProfileId,
  msg: MuteMessage,
) => Promise<ResponseFor<MuteMessage>>

/** Sends `audio.mute`; the shown state always comes from the agent (reply or push), never guessed. */
export function useToggleMute(
  profileId: ProfileId,
  request: MuteRequest = connectionManager.request,
) {
  const setAudio = useConnectionStore((s) => s.setAudio)
  const [pending, setPending] = useState<AudioTarget | null>(null)
  const pendingRef = useRef(false)

  /** Fire-and-forget so press handlers never await the request. */
  const setMuted = useCallback(
    (target: AudioTarget, muted: boolean) => {
      if (pendingRef.current) return
      pendingRef.current = true
      setPending(target)
      request(profileId, { type: 'audio.mute', target, muted })
        .then(
          (res) => setAudio(profileId, res.state),
          () => void notificationAsync(NotificationFeedbackType.Error),
        )
        .finally(() => {
          pendingRef.current = false
          setPending(null)
        })
    },
    [profileId, request, setAudio],
  )

  return { pending, setMuted }
}
