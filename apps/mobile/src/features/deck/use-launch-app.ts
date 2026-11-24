import { NotificationFeedbackType, notificationAsync } from 'expo-haptics'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { RequestMessage, ResponseFor } from '@/features/connection/connection-manager'
import { connectionManager } from '@/features/connection/connection-manager'
import type { ProfileId } from '@/features/profiles/store'

type OpenAppMessage = Extract<RequestMessage, { type: 'app.open' }>

export type OpenAppRequest = (
  profileId: ProfileId,
  msg: OpenAppMessage,
) => Promise<ResponseFor<OpenAppMessage>>

export type LaunchStatus = 'idle' | 'pending' | 'ok' | 'error'
type LaunchResult = Extract<LaunchStatus, 'ok' | 'error'>

export const RESULT_RESET_MS = 1500

const HAPTIC: Record<LaunchResult, NotificationFeedbackType> = {
  ok: NotificationFeedbackType.Success,
  error: NotificationFeedbackType.Error,
}

export function useLaunchApp(
  profileId: ProfileId,
  appId: string,
  request: OpenAppRequest = connectionManager.request,
) {
  const [status, setStatus] = useState<LaunchStatus>('idle')
  const pendingRef = useRef(false)
  const mountedRef = useRef(true)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = () => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
  }

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimer()
    }
  }, [])

  const finish = (result: LaunchResult) => {
    pendingRef.current = false
    if (!mountedRef.current) return
    void notificationAsync(HAPTIC[result])
    setStatus(result)
    timerRef.current = setTimeout(() => setStatus('idle'), RESULT_RESET_MS)
  }

  /** Fire-and-forget (returns void) so press handlers never await the request. */
  const launch = useCallback(() => {
    if (pendingRef.current) return
    pendingRef.current = true
    clearTimer()
    setStatus('pending')
    request(profileId, { type: 'app.open', appId }).then(
      (res) => finish(res.ok ? 'ok' : 'error'),
      () => finish('error'),
    )
  }, [profileId, appId, request])

  return { status, launch }
}
