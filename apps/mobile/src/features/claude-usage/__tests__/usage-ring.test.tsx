import { render, screen } from '@testing-library/react-native'
import { ClaudeIcon } from '../claude-icon'
import { UsageRing } from '../usage-ring'

const SIZE = 56
const STROKE = 5
const CIRCUMFERENCE = 2 * Math.PI * ((SIZE - STROKE) / 2)

// SVG elements as plain views: real ones hand the host transform/colors already processed
jest.mock('react-native-svg', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native')
  return { __esModule: true, default: View, Circle: View, Path: View }
})

const svgProps = (testID: string) =>
  screen.queryByTestId(testID, { includeHiddenElements: true })?.props
const arc = () => svgProps('usage-ring-arc')

describe('UsageRing', () => {
  it('fills the arc with the percentage, starting at 12 o’clock', async () => {
    await render(<UsageRing percent={45} />)
    expect(screen.getByText('45%')).toBeTruthy()
    expect(arc()?.strokeDashoffset).toBeCloseTo(CIRCUMFERENCE * 0.55)
    expect(arc()?.transform).toBe(`rotate(-90 ${SIZE / 2} ${SIZE / 2})`)
  })

  it('shows the real value above 100 with a full ring', async () => {
    await render(<UsageRing percent={130} />)
    expect(screen.getByText('130%')).toBeTruthy()
    expect(arc()?.strokeDashoffset).toBe(0)
  })

  it('shows a dash and only the track without a percentage', async () => {
    await render(<UsageRing percent={null} />)
    expect(screen.getByText('—')).toBeTruthy()
    expect(arc()).toBeUndefined()
    expect(screen.getByTestId('usage-ring-track')).toBeTruthy()
  })

  it('draws no arc at 0%', async () => {
    await render(<UsageRing percent={0} />)
    expect(screen.getByText('0%')).toBeTruthy()
    expect(arc()).toBeUndefined()
  })
})

describe('ClaudeIcon', () => {
  it('draws in the Claude orange, hidden from screen readers', async () => {
    await render(<ClaudeIcon />)
    const icon = screen.getByTestId('claude-icon', { includeHiddenElements: true })
    expect(icon.props.accessibilityElementsHidden).toBe(true)
    expect(icon.props.importantForAccessibility).toBe('no-hide-descendants')
    expect(svgProps('claude-icon-path')?.fill).toBe('#d97757')
  })
})
