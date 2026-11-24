import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { EmptyState } from '@/features/profiles/empty-state'
import { ProfileSwitcher } from '@/features/profiles/profile-switcher'
import type { Profile } from '@/features/profiles/store'
import { useProfilesStore } from '@/features/profiles/store'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))

const profile = (id: string, name: string): Profile => ({
  id,
  agentId: `agent-${id}`,
  name,
  os: 'windows',
  host: '192.168.0.10',
  port: 4455,
  token: 't',
  grid: { rows: 3, cols: 5 },
  pages: [[]],
  createdAt: 0,
})

beforeEach(() => {
  jest.clearAllMocks()
  useProfilesStore.setState({
    profiles: { a: profile('a', 'Desktop'), b: profile('b', 'Notebook') },
    activeId: 'a',
  })
})

describe('ProfileSwitcher', () => {
  it('switches active profile on press', async () => {
    await render(<ProfileSwitcher />)

    await fireEvent.press(screen.getByText('Notebook'))

    expect(useProfilesStore.getState().activeId).toBe('b')
  })

  it('opens settings route for the active profile', async () => {
    await render(<ProfileSwitcher />)

    await fireEvent.press(screen.getByLabelText('Configurar perfil'))

    expect(router.push).toHaveBeenCalledWith({ pathname: '/profile/[id]', params: { id: 'a' } })
  })
})

describe('EmptyState', () => {
  it('shows pair action linking to /pair', async () => {
    await render(<EmptyState />)

    await fireEvent.press(screen.getByText('Parear PC'))

    expect(router.push).toHaveBeenCalledWith('/pair')
  })

  it('pairs another computer while a profile is active', async () => {
    await render(<ProfileSwitcher />)
    await fireEvent.press(screen.getByRole('button', { name: 'Parear outro computador' }))
    expect(router.push).toHaveBeenCalledWith('/pair')
  })
})
