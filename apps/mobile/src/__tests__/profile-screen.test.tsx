import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'
import type { AlertButton } from 'react-native'
import { Alert } from 'react-native'
import ProfileScreen from '@/app/profile/[id]'
import { iconStorage } from '@/features/deck/icon-cache'
import type { Profile } from '@/features/profiles/store'
import { useProfilesStore } from '@/features/profiles/store'

jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(() => true), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: jest.fn(),
}))

const profile: Profile = {
  id: 'a',
  agentId: 'agent-a',
  name: 'Desktop',
  os: 'windows',
  host: '192.168.0.10',
  port: 4455,
  token: 't',
  grid: { rows: 3, cols: 5 },
  pages: [[]],
  createdAt: 0,
}

const alertButton = (text: string) => {
  const buttons = jest.mocked(Alert.alert).mock.calls[0][2] as AlertButton[]
  return buttons.find((b) => b.text === text)
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => {})
  jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'a' })
  useProfilesStore.setState({ profiles: { a: profile }, activeId: 'a' })
})

describe('ProfileScreen', () => {
  it('renames the profile', async () => {
    await render(<ProfileScreen />)

    await fireEvent.changeText(screen.getByLabelText('Nome do perfil'), 'Escritório')
    await fireEvent.press(screen.getByText('Salvar'))

    expect(useProfilesStore.getState().profiles.a.name).toBe('Escritório')
  })

  it('asks confirmation and removes only after confirm', async () => {
    iconStorage.set('a:com.apple.Safari', 'iVBORw0KGgo=')
    await render(<ProfileScreen />)

    await fireEvent.press(screen.getByText('Excluir perfil'))
    expect(Alert.alert).toHaveBeenCalledTimes(1)
    expect(useProfilesStore.getState().profiles.a).toBeDefined()

    await act(async () => alertButton('Excluir')?.onPress?.())

    expect(useProfilesStore.getState().profiles.a).toBeUndefined()
    expect(iconStorage.getAllKeys()).toEqual([])
    expect(router.back).toHaveBeenCalled()
  })

  it('keeps the profile when deletion is cancelled', async () => {
    await render(<ProfileScreen />)

    await fireEvent.press(screen.getByText('Excluir perfil'))
    await act(async () => alertButton('Cancelar')?.onPress?.())

    expect(useProfilesStore.getState().profiles.a).toBeDefined()
    expect(router.back).not.toHaveBeenCalled()
  })

  it('shows not-found view for unknown id', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ id: 'missing' })
    await render(<ProfileScreen />)

    expect(screen.getByText('Perfil não encontrado')).toBeTruthy()
  })

  it('grid editor changes rows/cols through setGrid and respects limits', async () => {
    useProfilesStore.setState({
      profiles: { a: { ...profile, grid: { rows: 5, cols: 5 }, pages: [Array(25).fill(null)] } },
    })
    await render(<ProfileScreen />)

    await fireEvent.press(screen.getByRole('button', { name: 'Menos linhas' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Mais colunas' }))

    expect(useProfilesStore.getState().profiles.a.grid).toEqual({ rows: 4, cols: 6 })
    expect(screen.getByLabelText('Linhas: 4')).toBeTruthy()
    await fireEvent.press(screen.getByRole('button', { name: 'Mais linhas' }))
    expect(screen.getByRole('button', { name: 'Mais linhas' })).toBeDisabled()
  })
})
