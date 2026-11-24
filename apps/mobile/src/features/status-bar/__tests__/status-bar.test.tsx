import { act, render, screen } from '@testing-library/react-native'
import { useConnectionStore } from '@/features/connection/store'
import { StatusBar } from '../status-bar'

jest.mock('@/features/status-bar/weather-widget', () => ({ WeatherWidget: () => null }))

const GB = 1024 ** 3

describe('StatusBar', () => {
  it('renders metrics for the given profile from the connection store', async () => {
    await render(<StatusBar profileId="p1" />)
    expect(screen.getByText('Offline')).toBeTruthy()
    await act(async () => {
      const { setStatus, setMetrics } = useConnectionStore.getState()
      setStatus('p1', 'online')
      setMetrics('p1', { cpu: 12, memUsed: 4 * GB, memTotal: 8 * GB, ts: 0 })
    })
    expect(screen.getByText('12%')).toBeTruthy()
    expect(screen.getByText('4.0 / 8.0 GB (50%)')).toBeTruthy()
  })
})
