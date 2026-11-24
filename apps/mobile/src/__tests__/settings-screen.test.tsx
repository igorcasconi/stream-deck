import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react-native'
import SettingsScreen from '@/app/settings'
import { searchCity } from '@/features/weather/api'
import { useWeatherSettings } from '@/features/weather/settings-store'

jest.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() },
}))
jest.mock('@/features/weather/api', () => ({ searchCity: jest.fn() }))

const CAMPINAS = { name: 'Campinas', region: 'São Paulo, Brasil', lat: -22.9, lon: -47.06 }

const renderScreen = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}
    >
      <SettingsScreen />
    </QueryClientProvider>,
  )

beforeEach(() => {
  jest.clearAllMocks()
  useWeatherSettings.setState({ mode: 'gps', city: null })
})

describe('SettingsScreen', () => {
  it('searching and picking a city saves it and switches to city mode', async () => {
    jest.mocked(searchCity).mockResolvedValue([CAMPINAS])
    await renderScreen()

    await fireEvent.changeText(screen.getByLabelText('Cidade'), 'campinas')
    await fireEvent.press(screen.getByRole('button', { name: 'Buscar' }))
    await fireEvent.press(await screen.findByText('Campinas — São Paulo, Brasil'))

    expect(searchCity).toHaveBeenCalledWith('campinas')
    expect(useWeatherSettings.getState()).toMatchObject({ mode: 'city', city: CAMPINAS })
    expect(screen.getByText('Cidade salva: Campinas — São Paulo, Brasil')).toBeTruthy()
  })

  it('shows a message when no city matches', async () => {
    jest.mocked(searchCity).mockResolvedValue([])
    await renderScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Buscar' }))
    expect(await screen.findByText('Nenhuma cidade encontrada')).toBeTruthy()
  })

  it('switches back to GPS keeping the saved city; shows Open-Meteo attribution', async () => {
    useWeatherSettings.setState({ mode: 'city', city: CAMPINAS })
    await renderScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'GPS' }))
    expect(useWeatherSettings.getState()).toMatchObject({ mode: 'gps', city: CAMPINAS })
    expect(screen.getByText('Dados de clima: Open-Meteo.com (CC BY 4.0)')).toBeTruthy()
  })
})
