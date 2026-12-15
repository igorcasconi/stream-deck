import type { Metrics } from '@stream-deck/shared'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { connectionManager } from '@/features/connection/connection-manager'
import { useConnectionStore } from '@/features/connection/store'
import { HomeScreen } from '../home-screen'

jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Error: 'error' },
}))

const GB = 1024 ** 3
const sample = (ts: number, cpu: number): Metrics => ({
  cpu,
  memUsed: 4 * GB,
  memTotal: 16 * GB,
  ts,
})

const cardOpacity = (label: RegExp) => screen.getByLabelText(label).props.style.opacity

beforeEach(() => useConnectionStore.setState({ connections: {} }))

describe('HomeScreen metric charts', () => {
  it('shows placeholders without history', async () => {
    await render(<HomeScreen profileId="a" />)
    expect(screen.getByLabelText('CPU —')).toBeTruthy()
    expect(screen.getByLabelText('RAM —')).toBeTruthy()
  })

  it('shows the latest CPU and RAM values while online', async () => {
    useConnectionStore.getState().setStatus('a', 'online')
    useConnectionStore.getState().setMetrics('a', sample(1000, 12))
    useConnectionStore.getState().setMetrics('a', sample(3000, 23.4))
    await render(<HomeScreen profileId="a" />)
    expect(screen.getByLabelText('CPU 23%')).toBeTruthy()
    expect(screen.getByLabelText('RAM 4.0 / 16.0 GB (25%)')).toBeTruthy()
    expect(cardOpacity(/^CPU/)).toBe(1)
  })

  it('fades the last chart when the profile goes offline', async () => {
    useConnectionStore.getState().setStatus('a', 'online')
    useConnectionStore.getState().setMetrics('a', sample(1000, 50))
    await render(<HomeScreen profileId="a" />)
    await act(async () => useConnectionStore.getState().reset('a'))
    expect(screen.getByLabelText('CPU 50%')).toBeTruthy()
    expect(cardOpacity(/^CPU/)).toBe(0.4)
    expect(cardOpacity(/^RAM/)).toBe(0.4)
  })

  it('shows each profile its own history', async () => {
    useConnectionStore.getState().setMetrics('a', sample(1000, 10))
    useConnectionStore.getState().setMetrics('b', sample(1000, 90))
    await render(<HomeScreen profileId="b" />)
    expect(screen.getByLabelText('CPU 90%')).toBeTruthy()
  })
})

describe('HomeScreen mute buttons', () => {
  const mic = () => screen.getByRole('switch', { name: 'Microfone' })
  const speaker = () => screen.getByRole('switch', { name: 'Som' })

  beforeEach(() => {
    jest.clearAllMocks()
    useConnectionStore.getState().setStatus('a', 'online')
  })

  it('are disabled until the agent reports the audio state', async () => {
    await render(<HomeScreen profileId="a" />)
    expect(mic()).toBeDisabled()
    expect(speaker()).toBeDisabled()
  })

  it('reflect the muted state and request the opposite on press', async () => {
    useConnectionStore.getState().setAudio('a', { outputMuted: true, inputMuted: false })
    jest.mocked(connectionManager.request).mockResolvedValue({
      type: 'audio.mute.result',
      reqId: 'r1',
      state: { outputMuted: false, inputMuted: false },
    })
    await render(<HomeScreen profileId="a" />)
    expect(speaker()).toBeChecked()
    expect(mic()).not.toBeChecked()

    await fireEvent.press(speaker())
    expect(jest.mocked(connectionManager.request).mock.calls).toEqual([
      ['a', { type: 'audio.mute', target: 'output', muted: false }],
    ])
    expect(speaker()).not.toBeChecked()
  })

  it('disable the microphone when there is no input device', async () => {
    useConnectionStore.getState().setAudio('a', { outputMuted: false, inputMuted: null })
    await render(<HomeScreen profileId="a" />)
    expect(mic()).toBeDisabled()
    expect(speaker()).toBeEnabled()
  })

  it('are disabled while offline', async () => {
    useConnectionStore.getState().setAudio('a', { outputMuted: false, inputMuted: false })
    useConnectionStore.getState().setStatus('a', 'reconnecting')
    await render(<HomeScreen profileId="a" />)
    expect(mic()).toBeDisabled()
    expect(speaker()).toBeDisabled()
  })
})

describe('HomeScreen player row', () => {
  const claudeCard = () => screen.queryByTestId('claude-usage-card')

  it('gives the player the whole row without claude usage', async () => {
    await render(<HomeScreen profileId="a" />)
    expect(claudeCard()).toBeNull()
    expect(screen.getByTestId('media-slot').props.className).toContain('flex-[3]')
  })

  it('shows the claude usage card next to the player', async () => {
    useConnectionStore.getState().setClaude('a', {
      today: { tokens: 340_000, percent: 12 },
      week: { tokens: 1_200_000, percent: 45 },
    })
    await render(<HomeScreen profileId="a" />)
    expect(claudeCard()).toBeTruthy()
    expect(screen.getByText('Nada tocando')).toBeTruthy()
    expect(screen.getByTestId('claude-slot').props.className).toContain('flex-[2]')
  })
})
