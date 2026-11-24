import { Text } from 'react-native'
import { fireEvent, renderRouter, screen } from 'expo-router/testing-library'
import TabsLayout from '@/app/(tabs)/_layout'
import { useConnectionStore } from '@/features/connection/store'
import type { Profile } from '@/features/profiles/store'
import { GRID, SLOT_COUNT, useProfilesStore } from '@/features/profiles/store'

jest.mock('@/features/status-bar/weather-widget', () => ({ WeatherWidget: () => null }))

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

const routes = {
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => <Text>home screen</Text>,
  '(tabs)/apps': () => <Text>apps screen</Text>,
  pair: () => <Text>pair screen</Text>,
}

beforeEach(() => {
  useProfilesStore.setState({ profiles: { a: profile }, activeId: 'a' })
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setStatus('a', 'online')
})

describe('TabsLayout', () => {
  it('opens on the home tab with the shared header', async () => {
    await renderRouter(routes)
    expect(screen).toHavePathname('/')
    expect(screen.getByText('home screen')).toBeTruthy()
    expect(screen.getByText('MacBook')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Re-escanear QR' })).toBeNull()
  })

  it('switches to the apps tab keeping the header', async () => {
    await renderRouter(routes)
    expect(screen.getByRole('tab', { name: 'Início' })).toBeSelected()
    await fireEvent.press(screen.getByRole('tab', { name: 'Apps' }))
    expect(screen).toHavePathname('/apps')
    expect(screen.getByRole('tab', { name: 'Apps' })).toBeSelected()
    expect(screen.getByRole('tab', { name: 'Início' })).not.toBeSelected()
    expect(screen.getByText('apps screen')).toBeTruthy()
    expect(screen.getByText('MacBook')).toBeTruthy()
  })

  it.each(['offline', 'unauthorized', 'reconnecting'] as const)(
    '%s → banner re-scan opens pair',
    async (status) => {
      useConnectionStore.getState().setStatus('a', status)
      await renderRouter(routes)
      await fireEvent.press(screen.getByRole('button', { name: 'Re-escanear QR' }))
      expect(screen).toHavePathname('/pair')
    },
  )

  it('shows the empty state when there are no profiles', async () => {
    useProfilesStore.setState({ profiles: {}, activeId: null })
    await renderRouter(routes)
    await fireEvent.press(screen.getByRole('button', { name: 'Parear PC' }))
    expect(screen).toHavePathname('/pair')
  })
})
