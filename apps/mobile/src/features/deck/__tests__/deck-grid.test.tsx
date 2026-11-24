import { fireEvent, render, screen } from '@testing-library/react-native'
import type { AlertButton } from 'react-native'
import { Alert } from 'react-native'
import type { DeckSlot } from '@/features/profiles/store'
import { GRID, SLOT_COUNT } from '@/features/profiles/store'
import { DeckGrid } from '../deck-grid'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))
jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))

const SAFARI = { id: 'b1', appId: 'com.apple.Safari', appName: 'Safari' }

const slotsWith = (entries: Record<number, DeckSlot>): DeckSlot[] =>
  Array.from({ length: SLOT_COUNT }, (_, i) => entries[i] ?? null)

const setup = async (slots: DeckSlot[] = slotsWith({})) => {
  const handlers = { onAdd: jest.fn(), onEdit: jest.fn(), onRemove: jest.fn() }
  await render(<DeckGrid profileId="p1" grid={GRID} page={0} slots={slots} online {...handlers} />)
  return handlers
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
})

describe('DeckGrid', () => {
  it('renders 15 empty slots for an empty deck', async () => {
    await setup()
    expect(screen.getAllByRole('button', { name: 'Adicionar app' })).toHaveLength(SLOT_COUNT)
  })

  it('empty slot reports its index', async () => {
    const { onAdd } = await setup()
    fireEvent.press(screen.getAllByRole('button', { name: 'Adicionar app' })[7])
    expect(onAdd.mock.calls).toEqual([[7]])
  })

  it('filled slot renders a DeckButton in place of the empty slot', async () => {
    await setup(slotsWith({ 3: SAFARI }))
    expect(screen.getByRole('button', { name: 'Safari' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Adicionar app' })).toHaveLength(SLOT_COUNT - 1)
  })

  it('long-press menu forwards the button to edit/remove', async () => {
    const { onEdit, onRemove } = await setup(slotsWith({ 0: SAFARI }))
    fireEvent(screen.getByRole('button', { name: 'Safari' }), 'longPress')
    const buttons = jest.mocked(Alert.alert).mock.calls[0][2] as AlertButton[]
    buttons.find((b) => b.text === 'Editar rótulo')?.onPress?.()
    buttons.find((b) => b.text === 'Remover')?.onPress?.()
    expect(onEdit.mock.calls).toEqual([[SAFARI]])
    expect(onRemove.mock.calls).toEqual([[SAFARI]])
  })
})
