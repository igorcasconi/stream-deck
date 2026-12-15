import type { ClaudeUsage } from '@stream-deck/shared'
import { act, render, screen } from '@testing-library/react-native'
import { useConnectionStore } from '@/features/connection/store'
import { ClaudeUsageCard } from '../claude-usage-card'

const usage: ClaudeUsage = {
  today: { tokens: 340_000, percent: 12.4 },
  week: { tokens: 1_200_000, percent: 45 },
}

const card = () => screen.getByTestId('claude-usage-card')

beforeEach(() => {
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setStatus('a', 'online')
})

describe('ClaudeUsageCard', () => {
  it('shows today and this week with percentage and abbreviated tokens', async () => {
    useConnectionStore.getState().setClaude('a', usage)
    await render(<ClaudeUsageCard profileId="a" />)
    expect(screen.getByLabelText('Claude hoje 12%, 340k tokens')).toBeTruthy()
    expect(screen.getByLabelText('Claude semana 45%, 1.2M tokens')).toBeTruthy()
    expect(screen.getByText('Hoje')).toBeTruthy()
    expect(screen.getByText('Semana')).toBeTruthy()
    expect(screen.getByText('1.2M')).toBeTruthy()
    expect(card().props.style.opacity).toBe(1)
  })

  it('shows a dash for each missing value', async () => {
    useConnectionStore.getState().setClaude('a', {
      today: { tokens: null, percent: null },
      week: { tokens: null, percent: 9 },
    })
    await render(<ClaudeUsageCard profileId="a" />)
    expect(screen.getByLabelText('Claude hoje —, — tokens')).toBeTruthy()
    expect(screen.getByLabelText('Claude semana 9%, — tokens')).toBeTruthy()
  })

  it('fades the last values when the profile goes offline', async () => {
    useConnectionStore.getState().setClaude('a', usage)
    await render(<ClaudeUsageCard profileId="a" />)
    await act(async () => useConnectionStore.getState().reset('a'))
    expect(screen.getByLabelText('Claude hoje 12%, 340k tokens')).toBeTruthy()
    expect(card().props.style.opacity).toBe(0.4)
  })

  it('renders nothing without usage', async () => {
    await render(<ClaudeUsageCard profileId="a" />)
    expect(screen.queryByTestId('claude-usage-card')).toBeNull()
  })

  it('shows the Claude icon', async () => {
    useConnectionStore.getState().setClaude('a', usage)
    await render(<ClaudeUsageCard profileId="a" />)
    expect(screen.getByTestId('claude-icon', { includeHiddenElements: true })).toBeTruthy()
  })
})
