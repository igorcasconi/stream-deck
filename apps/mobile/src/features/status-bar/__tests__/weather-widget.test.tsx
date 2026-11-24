import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import type { WeatherState } from '@/features/weather/use-weather'
import { formatTime } from '../format'
import { WeatherView } from '../weather-widget'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))

const UPDATED_AT = new Date(2026, 10, 24, 9, 5).getTime()

const state = (overrides: Partial<WeatherState> = {}): WeatherState => ({
  forecast: { temperature: 23.4, weatherCode: 3, min: 17.2, max: 28.6 },
  updatedAt: UPDATED_AT,
  stale: false,
  needsCity: false,
  ...overrides,
})

describe('WeatherView', () => {
  it('shows icon, rounded temperature and min/max', async () => {
    await render(<WeatherView {...state()} />)
    expect(screen.getByText('☁️')).toBeTruthy()
    expect(screen.getByText('23°')).toBeTruthy()
    expect(screen.getByText('17° / 29°')).toBeTruthy()
    expect(screen.queryByText(/atualizado às/)).toBeNull()
  })

  it('stale data shows the last update time', async () => {
    await render(<WeatherView {...state({ stale: true })} />)
    expect(screen.getByText(`atualizado às ${formatTime(new Date(UPDATED_AT))}`)).toBeTruthy()
    expect(screen.getByText('23°')).toBeTruthy()
  })

  it('without data shows a dash; without location asks for a city', async () => {
    await render(<WeatherView {...state({ forecast: null, updatedAt: null })} />)
    expect(screen.getByText('—')).toBeTruthy()

    await render(<WeatherView {...state({ forecast: null, updatedAt: null, needsCity: true })} />)
    expect(screen.getByText('Definir cidade')).toBeTruthy()
  })

  it('tapping opens the weather settings', async () => {
    await render(<WeatherView {...state()} />)
    await fireEvent.press(screen.getByRole('button', { name: 'Nublado' }))
    expect(router.push).toHaveBeenCalledWith('/settings')
  })
})
