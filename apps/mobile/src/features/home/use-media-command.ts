import type { MediaCommand } from '@stream-deck/shared'
import { NotificationFeedbackType, notificationAsync } from 'expo-haptics'
import { useCallback } from 'react'
import type { RequestMessage, ResponseFor } from '@/features/connection/connection-manager'
import { connectionManager } from '@/features/connection/connection-manager'
import type { ProfileId } from '@/features/profiles/store'

type CommandMessage = Extract<RequestMessage, { type: 'media.command' }>

export type MediaCommandRequest = (
  profileId: ProfileId,
  msg: CommandMessage,
) => Promise<ResponseFor<CommandMessage>>

/** Fire-and-forget: the card updates from the agent's `media.state` push, not from the reply. */
export function useMediaCommand(
  profileId: ProfileId,
  request: MediaCommandRequest = connectionManager.request,
) {
  return useCallback(
    (command: MediaCommand) => {
      request(profileId, { type: 'media.command', command }).catch(
        () => void notificationAsync(NotificationFeedbackType.Error),
      )
    },
    [profileId, request],
  )
}
