import { fireEvent, render, screen } from '@testing-library/react-native'
import { AreaChart } from '../area-chart'

describe('AreaChart', () => {
  it('draws the area and line once its width is measured', async () => {
    await render(<AreaChart values={[0, 100]} color="#3b82f6" height={100} />)
    expect(screen.getByTestId('area-chart-line').props.d).toBe('')

    await fireEvent(screen.getByTestId('area-chart'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 290, height: 100 } },
    })
    expect(screen.getByTestId('area-chart-line').props.d).toBe('M280 100 L290 0')
    expect(screen.getByTestId('area-chart-fill').props.d).toBe(
      'M280 100 L290 0 L290 100 L280 100 Z',
    )
  })
})
