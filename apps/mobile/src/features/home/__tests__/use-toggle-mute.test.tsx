import { act, renderHook } from '@testing-library/react-native'
import { notificationAsync } from 'expo-haptics'
import { useConnectionStore } from '@/features/connection/store'
import type { MuteRequest } from '../use-toggle-mute'
import { useToggleMute } from '../use-toggle-mute'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error' },
}))

const audio = () => useConnectionStore.getState().connections.a?.audio

beforeEach(() => {
  jest.clearAllMocks()
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setAudio('a', { outputMuted: false, inputMuted: false })
})

describe('useToggleMute', () => {
  it('sends audio.mute and stores the state the agent confirms', async () => {
    const request: jest.MockedFunction<MuteRequest> = jest.fn(async (_id, msg) => ({
      type: 'audio.mute.result' as const,
      reqId: 'r1',
      state: { outputMuted: false, inputMuted: msg.muted },
    }))
    const { result } = await renderHook(() => useToggleMute('a', request))

    await act(async () => result.current.setMuted('input', true))

    expect(request.mock.calls).toEqual([
      ['a', { type: 'audio.mute', target: 'input', muted: true }],
    ])
    expect(audio()).toEqual({ outputMuted: false, inputMuted: true })
    expect(result.current.pending).toBeNull()
  })

  it('keeps the last known state and vibrates on failure', async () => {
    const request = jest.fn((): ReturnType<MuteRequest> => Promise.reject(new Error('x')))
    const { result } = await renderHook(() => useToggleMute('a', request))

    await act(async () => result.current.setMuted('output', true))

    expect(audio()).toEqual({ outputMuted: false, inputMuted: false })
    expect(notificationAsync).toHaveBeenCalledWith('error')
  })

  it('ignores presses while a command is in flight', async () => {
    let resolve: (value: Awaited<ReturnType<MuteRequest>>) => void = () => {}
    const request = jest.fn((): ReturnType<MuteRequest> => new Promise((done) => (resolve = done)))
    const { result } = await renderHook(() => useToggleMute('a', request))

    await act(async () => result.current.setMuted('output', true))
    expect(result.current.pending).toBe('output')
    await act(async () => result.current.setMuted('input', true))
    expect(request).toHaveBeenCalledTimes(1)

    await act(async () =>
      resolve({
        type: 'audio.mute.result',
        reqId: 'r',
        state: { outputMuted: true, inputMuted: false },
      }),
    )
    expect(result.current.pending).toBeNull()
    expect(audio()?.outputMuted).toBe(true)
  })
})
