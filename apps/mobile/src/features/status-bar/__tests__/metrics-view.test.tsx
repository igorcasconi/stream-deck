import { render, screen } from '@testing-library/react-native'
import { MetricsView } from '../metrics-view'

const GB = 1024 ** 3
const metrics = { cpu: 37, memUsed: 8 * GB, memTotal: 16 * GB, ts: 0 }

describe('MetricsView', () => {
  it('shows CPU and RAM when online', async () => {
    await render(<MetricsView status="online" metrics={metrics} />)
    expect(screen.getByText('37%')).toBeTruthy()
    expect(screen.getByText('8.0 / 16.0 GB (50%)')).toBeTruthy()
    expect(screen.queryByText('Offline')).toBeNull()
  })

  it('shows — and offline indicator when not online', async () => {
    await render(<MetricsView status="reconnecting" metrics={metrics} />)
    expect(screen.getAllByText('—')).toHaveLength(2)
    expect(screen.getByText('Offline')).toBeTruthy()
  })

  it('shows — when online but metrics are missing', async () => {
    await render(<MetricsView status="online" metrics={null} />)
    expect(screen.getAllByText('—')).toHaveLength(2)
  })
})
