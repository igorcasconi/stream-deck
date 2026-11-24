import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import type { LocationApi } from '../location'
import { useWeatherSettings } from '../settings-store'
import { useWeather, WEATHER_REFRESH_MS } from '../use-weather'

const body = (temperature: number) => ({
  current: { temperature_2m: temperature, weather_code: 0 },
  daily: { temperature_2m_min: [10], temperature_2m_max: [20] },
})

const ok = (value: unknown) => ({ ok: true, status: 200, json: async () => value }) as Response

const location = {
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getLastKnownPositionAsync: jest.fn(async () => ({ coords: { latitude: 1, longitude: 2 } })),
  getCurrentPositionAsync: jest.fn(),
} as unknown as LocationApi

const setup = async (fetchImpl: jest.Mock, now = () => Date.now()) => {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  clients.push(client)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )
  const hook = await renderHook(() => useWeather({ location, fetchImpl, now }), { wrapper })
  return { client, ...hook }
}

const clients: QueryClient[] = []

// Drop the 30-min refetch timers so jest can exit
afterEach(() => clients.splice(0).forEach((client) => client.clear()))

beforeEach(() => {
  useWeatherSettings.setState({ mode: 'gps', city: null })
})

describe('useWeather', () => {
  it('loads the forecast for the GPS position', async () => {
    const fetchImpl = jest.fn(async () => ok(body(21)))
    const { result } = await setup(fetchImpl)
    await waitFor(() => expect(result.current.forecast?.temperature).toBe(21))
    expect(result.current.stale).toBe(false)
    expect(result.current.updatedAt).toEqual(expect.any(Number))
  })

  it('keeps the last forecast and its updatedAt when a refresh fails', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(ok(body(21)))
      .mockRejectedValue(new Error('offline'))
    const { result, client } = await setup(fetchImpl)
    await waitFor(() => expect(result.current.forecast).not.toBeNull())
    const { updatedAt } = result.current

    await act(() => client.refetchQueries())

    await waitFor(() => expect(result.current.stale).toBe(true))
    expect(result.current.forecast?.temperature).toBe(21)
    expect(result.current.updatedAt).toBe(updatedAt)
  })

  it('marks a forecast older than 30 min as stale', async () => {
    const later = Date.now() + 2 * WEATHER_REFRESH_MS
    const { result } = await setup(
      jest.fn(async () => ok(body(21))),
      () => later,
    )
    await waitFor(() => expect(result.current.forecast).not.toBeNull())
    expect(result.current.stale).toBe(true)
  })

  it('asks for a city when GPS is denied and none is saved', async () => {
    jest
      .mocked(location.requestForegroundPermissionsAsync)
      .mockResolvedValueOnce({ granted: false } as never)
    const fetchImpl = jest.fn()
    const { result } = await setup(fetchImpl)
    await waitFor(() => expect(result.current.needsCity).toBe(true))
    expect(fetchImpl).not.toHaveBeenCalled()
  })
})
