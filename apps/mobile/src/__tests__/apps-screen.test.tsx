import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { AlertButton } from 'react-native'
import { Alert } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createGestureController } from 'react-native-gesture-handler/jest-utils'
import AppsScreen from '@/app/(tabs)/apps'
import { connectionManager } from '@/features/connection/connection-manager'
import { useConnectionStore } from '@/features/connection/store'
import type { Profile } from '@/features/profiles/store'
import { GRID, SLOT_COUNT, useProfilesStore } from '@/features/profiles/store'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))
jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))

const profile: Profile = {
  id: 'a',
  agentId: 'agent-a',
  name: 'MacBook',
  os: 'macos',
  host: '192.168.0.5',
  port: 47821,
  token: 't',
  grid: { ...GRID },
  pages: [Array.from({ length: SLOT_COUNT }, () => null)],
  createdAt: 0,
}

const SAFARI = { id: 'com.apple.Safari', name: 'Safari' }

const addSlots = () => screen.queryAllByRole('button', { name: 'Adicionar app' })
const firstSlot = () => useProfilesStore.getState().profiles.a.pages[0][0]

beforeEach(() => {
  jest.clearAllMocks()
  useProfilesStore.setState({ profiles: { a: profile }, activeId: 'a' })
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setStatus('a', 'online')
})

describe('AppsScreen', () => {
  it('renders the active profile deck', async () => {
    await render(<AppsScreen />)
    expect(addSlots()).toHaveLength(SLOT_COUNT)
    expect(screen.getByRole('button', { name: 'Organizar' })).toBeTruthy()
  })

  it('empty slot → app picker → button saved in that slot', async () => {
    jest.mocked(connectionManager.request).mockResolvedValue({
      type: 'apps.list.result',
      reqId: 'r1',
      apps: [SAFARI],
    })
    await render(<AppsScreen />)
    await fireEvent.press(addSlots()[0])
    await fireEvent.press(await screen.findByText('Safari'))
    expect(firstSlot()).toMatchObject({ appId: SAFARI.id, appName: 'Safari' })
    // 7 free slots left on page 1 + a blank page 2 for new buttons
    expect(addSlots()).toHaveLength(SLOT_COUNT - 1 + SLOT_COUNT)
  })

  it('edits a button label through the label editor', async () => {
    useProfilesStore.getState().addButton('a', 0, { appId: SAFARI.id, appName: 'Safari' })
    await render(<AppsScreen />)
    await openLabelEditor('Safari')
    await fireEvent.changeText(screen.getByLabelText('Rótulo'), '  Web  ')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    expect(firstSlot()?.label).toBe('Web')
    expect(screen.getByRole('button', { name: 'Web' })).toBeTruthy()
  })

  it('organizing: dragging a button to another slot moves it in the store', async () => {
    useProfilesStore.getState().addButton('a', 0, { appId: SAFARI.id, appName: 'Safari' })
    await render(<AppsScreen />, { wrapper: GestureHandlerRootView })
    await fireEvent.press(screen.getByRole('button', { name: 'Organizar' }))
    // 2×4 grid in a 652×400 area: the drop point (200, 70) lands on slot 1
    await fireEvent(screen.getByTestId('deck-area'), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 652, height: 400 } },
    })
    const safari = firstSlot()?.id ?? ''
    const pan = createGestureController(`drag-${safari}`)
    await act(async () => {
      pan.begin({ x: 10, y: 10, absoluteX: 60, absoluteY: 60 })
      pan.activate({ x: 10, y: 10, absoluteX: 60, absoluteY: 60 })
      pan.update({ absoluteX: 200, absoluteY: 70 })
      pan.end({ absoluteX: 200, absoluteY: 70 })
    })
    const [page] = useProfilesStore.getState().profiles.a.pages
    expect(page[0]).toBeNull()
    expect(page[1]).toMatchObject({ id: safari, appName: 'Safari' })
    await fireEvent.press(screen.getByRole('button', { name: 'Concluir' }))
    expect(screen.getByRole('button', { name: 'Organizar' })).toBeTruthy()
  })
})

async function openLabelEditor(name: string) {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await fireEvent(screen.getByRole('button', { name }), 'longPress')
  const buttons: AlertButton[] = alert.mock.calls[0][2] ?? []
  await act(async () => buttons.find((b) => b.text === 'Editar rótulo')?.onPress?.())
}
