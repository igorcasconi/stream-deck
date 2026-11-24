import type { Metrics } from '@stream-deck/shared'
import { act, render, screen } from '@testing-library/react-native'
import { useConnectionStore } from '@/features/connection/store'
import { HomeScreen } from '../home-screen'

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
