import { render, screen } from '@testing-library/react-native'
import { PROTOCOL_VERSION } from '@stream-deck/shared'
import HomeScreen from '@/app/index'

describe('HomeScreen', () => {
  it('renders the app title and shared protocol version', async () => {
    await render(<HomeScreen />)
    expect(screen.getByText('Stream Deck')).toBeTruthy()
    expect(screen.getByText(`Protocolo v${PROTOCOL_VERSION}`)).toBeTruthy()
  })
})
