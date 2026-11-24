import { fireEvent, render, screen } from '@testing-library/react-native'
import type { DeckSlot } from '@/features/profiles/store'
import { DeckPager } from '../deck-pager'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))
jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))

const GRID = { rows: 1, cols: 2 }
const button = (id: string) => ({ id, appId: `app.${id}`, appName: id.toUpperCase() })

const setup = async (pages: DeckSlot[][]) => {
  const onAdd = jest.fn()
  await render(
    <DeckPager
      profileId="p1"
      grid={GRID}
      pages={pages}
      online
      onAdd={onAdd}
      onEdit={jest.fn()}
      onRemove={jest.fn()}
    />,
  )
  return { onAdd }
}

const addSlots = () => screen.getAllByRole('button', { name: 'Adicionar app' })

describe('DeckPager', () => {
  it('renders every page plus a blank one for new buttons', async () => {
    await setup([
      [button('a'), button('b')],
      [button('c'), null],
    ])
    expect(screen.getByRole('button', { name: 'A' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'C' })).toBeTruthy()
    expect(addSlots()).toHaveLength(1 + 2)
    expect(screen.getByLabelText('Página 1 de 3')).toBeTruthy()
  })

  it('an empty last page is not duplicated and a single page hides the indicator', async () => {
    await setup([[null, null]])
    expect(addSlots()).toHaveLength(2)
    expect(screen.queryByLabelText(/Página/)).toBeNull()
  })

  it('adding reports the page and slot', async () => {
    const { onAdd } = await setup([[button('a'), button('b')]])
    await fireEvent.press(addSlots()[1])
    expect(onAdd.mock.calls).toEqual([[{ page: 1, slot: 1 }]])
  })

  it('the indicator follows the page scrolled to', async () => {
    await setup([
      [button('a'), button('b')],
      [button('c'), null],
    ])
    const pager = screen.getByTestId('deck-pager')
    await fireEvent(pager, 'layout', { nativeEvent: { layout: { width: 400, height: 200 } } })
    await fireEvent(pager, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 400, y: 0 } } })
    expect(screen.getByLabelText('Página 2 de 3')).toBeTruthy()
  })
})
