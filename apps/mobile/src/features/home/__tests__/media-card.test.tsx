import type { MediaState } from '@stream-deck/shared'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { connectionManager } from '@/features/connection/connection-manager'
import { useConnectionStore } from '@/features/connection/store'
import { MediaCard } from '../media-card'
import { formatTrackTime } from '../track-time'

jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn(() => Promise.resolve({ ok: true })) },
}))
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error' },
}))

const media = (overrides: Partial<MediaState> = {}): MediaState => ({
  title: 'Ogum Ogum',
  artist: 'Criolo',
  album: 'Sobre Viver',
  appName: 'Google Chrome',
  durationSec: 230,
  elapsedSec: 23,
  elapsedAt: Date.now(),
  playing: false,
  ...overrides,
})

const control = (name: string) => screen.getByRole('button', { name })

beforeEach(() => {
  jest.clearAllMocks()
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setStatus('a', 'online')
})

describe('MediaCard', () => {
  it('shows an empty state with disabled controls when nothing plays', async () => {
    await render(<MediaCard profileId="a" />)
    expect(screen.getByText('Nada tocando')).toBeTruthy()
    expect(screen.getByTestId('media-cover-generic')).toBeTruthy()
    expect(control('Tocar')).toBeDisabled()
    expect(control('Próxima faixa')).toBeDisabled()
  })

  it('shows the track, its source, cover and progress', async () => {
    useConnectionStore.getState().setMedia('a', media(), { mime: 'image/jpeg', data: '/9j/4AAQ' })
    await render(<MediaCard profileId="a" />)
    expect(screen.getByText('Ogum Ogum')).toBeTruthy()
    expect(screen.getByText('Criolo · Google Chrome')).toBeTruthy()
    expect(screen.getByTestId('media-cover').props.source).toEqual({
      uri: 'data:image/jpeg;base64,/9j/4AAQ',
    })
    expect(screen.getByText('0:23')).toBeTruthy()
    expect(screen.getByText('3:50')).toBeTruthy()
    expect(screen.getByTestId('media-progress')).toHaveStyle({ width: '10%' })
  })

  it('falls back to the generic cover and hides progress without a duration', async () => {
    useConnectionStore.getState().setMedia('a', media({ durationSec: null }), null)
    await render(<MediaCard profileId="a" />)
    expect(screen.getByTestId('media-cover-generic')).toBeTruthy()
    expect(screen.queryByTestId('media-progress')).toBeNull()
  })

  it('sends each control command and switches play/pause by state', async () => {
    useConnectionStore.getState().setMedia('a', media({ playing: true }), null)
    await render(<MediaCard profileId="a" />)
    await fireEvent.press(control('Faixa anterior'))
    await fireEvent.press(control('Pausar'))
    await fireEvent.press(control('Próxima faixa'))
    expect(jest.mocked(connectionManager.request).mock.calls).toEqual([
      ['a', { type: 'media.command', command: 'previous' }],
      ['a', { type: 'media.command', command: 'toggle' }],
      ['a', { type: 'media.command', command: 'next' }],
    ])
  })

  it('disables controls while offline', async () => {
    useConnectionStore.getState().setMedia('a', media(), null)
    useConnectionStore.getState().setStatus('a', 'reconnecting')
    await render(<MediaCard profileId="a" />)
    expect(control('Tocar')).toBeDisabled()
  })
})

describe('formatTrackTime', () => {
  it('formats minutes and hours', () => {
    expect(formatTrackTime(0)).toBe('0:00')
    expect(formatTrackTime(230.9)).toBe('3:50')
    expect(formatTrackTime(3725)).toBe('1:02:05')
  })
})
