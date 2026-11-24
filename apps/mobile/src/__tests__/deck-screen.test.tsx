import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import type { AlertButton } from 'react-native'
import { Alert } from 'react-native'
import DeckScreen from '@/app/index'
import { connectionManager } from '@/features/connection/connection-manager'
import { useConnectionStore } from '@/features/connection/store'
import type { Profile } from '@/features/profiles/store'
import { SLOT_COUNT, useProfilesStore } from '@/features/profiles/store'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
jest.mock('@/features/status-bar/weather-widget', () => ({ WeatherWidget: () => null }))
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
  grid: { rows: 3, cols: 5 },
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

describe('DeckScreen', () => {
  it('shows the empty state when there are no profiles', async () => {
    useProfilesStore.setState({ profiles: {}, activeId: null })
    await render(<DeckScreen />)
    await fireEvent.press(screen.getByRole('button', { name: 'Parear PC' }))
    expect(router.push).toHaveBeenCalledWith('/pair')
  })

  it('renders the active profile deck without a banner while online', async () => {
    await render(<DeckScreen />)
    expect(screen.getByText('MacBook')).toBeTruthy()
    expect(addSlots()).toHaveLength(SLOT_COUNT)
    expect(screen.queryByRole('button', { name: 'Re-escanear QR' })).toBeNull()
  })

  it.each(['offline', 'unauthorized'] as const)(
    '%s → banner re-scan opens pair',
    async (status) => {
      useConnectionStore.getState().setStatus('a', status)
      await render(<DeckScreen />)
      await fireEvent.press(screen.getByRole('button', { name: 'Re-escanear QR' }))
      expect(router.push).toHaveBeenCalledWith('/pair')
    },
  )

  it('empty slot → app picker → button saved in that slot', async () => {
    jest.mocked(connectionManager.request).mockResolvedValue({
      type: 'apps.list.result',
      reqId: 'r1',
      apps: [SAFARI],
    })
    await render(<DeckScreen />)
    await fireEvent.press(addSlots()[0])
    await fireEvent.press(await screen.findByText('Safari'))
    expect(firstSlot()).toMatchObject({ appId: SAFARI.id, appName: 'Safari' })
    // 14 free slots left on page 1 + a blank page 2 for new buttons
    expect(addSlots()).toHaveLength(SLOT_COUNT - 1 + SLOT_COUNT)
  })

  it('edits a button label through the label editor', async () => {
    useProfilesStore.getState().addButton('a', 0, { appId: SAFARI.id, appName: 'Safari' })
    await render(<DeckScreen />)
    await openLabelEditor('Safari')
    await fireEvent.changeText(screen.getByLabelText('Rótulo'), '  Web  ')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    expect(firstSlot()?.label).toBe('Web')
    expect(screen.getByRole('button', { name: 'Web' })).toBeTruthy()
  })
})

async function openLabelEditor(name: string) {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  await fireEvent(screen.getByRole('button', { name }), 'longPress')
  const buttons: AlertButton[] = alert.mock.calls[0][2] ?? []
  await act(async () => buttons.find((b) => b.text === 'Editar rótulo')?.onPress?.())
}
