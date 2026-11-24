import { act, renderHook } from '@testing-library/react-native'
import { notificationAsync } from 'expo-haptics'
import type { MediaCommandRequest } from '../use-media-command'
import { useMediaCommand } from '../use-media-command'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error' },
}))

beforeEach(() => jest.clearAllMocks())

describe('useMediaCommand', () => {
  it('sends the command to the profile agent', async () => {
    const request = jest.fn<ReturnType<MediaCommandRequest>, Parameters<MediaCommandRequest>>(
      async () => ({ type: 'media.command.result', reqId: 'r1', ok: true }),
    )
    const { result } = await renderHook(() => useMediaCommand('a', request))
    await act(async () => result.current('next'))
    expect(request.mock.calls).toEqual([['a', { type: 'media.command', command: 'next' }]])
    expect(notificationAsync).not.toHaveBeenCalled()
  })

  it('vibrates when the agent rejects the command', async () => {
    const request = jest.fn((): ReturnType<MediaCommandRequest> => Promise.reject(new Error('x')))
    const { result } = await renderHook(() => useMediaCommand('a', request))
    await act(async () => result.current('toggle'))
    expect(notificationAsync).toHaveBeenCalledWith('error')
  })
})
