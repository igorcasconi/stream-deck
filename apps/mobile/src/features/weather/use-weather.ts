import { useQuery } from '@tanstack/react-query'
import type { Forecast } from './api'
import { fetchForecast } from './api'
import type { LocationApi } from './location'
import { LocationUnavailableError, resolveCoords } from './location'
import { useWeatherSettings } from './settings-store'

export const WEATHER_REFRESH_MS = 30 * 60_000

export interface WeatherState {
  forecast: Forecast | null
  /** Epoch ms of the forecast shown, or null before the first success. */
  updatedAt: number | null
  /** Showing an old forecast: last refresh failed or it is older than 30 min. */
  stale: boolean
  needsCity: boolean
}

export interface WeatherDeps {
  location?: LocationApi
  fetchImpl?: typeof fetch
  now?: () => number
}

/**
 * Refreshes every 30 min and on return to foreground when stale (focusManager ↔ AppState in
 * `lib/query-client`). React Query keeps the last forecast when a refresh fails.
 */
export const useWeather = ({
  location,
  fetchImpl,
  now = Date.now,
}: WeatherDeps = {}): WeatherState => {
  const mode = useWeatherSettings((s) => s.mode)
  const city = useWeatherSettings((s) => s.city)

  const query = useQuery({
    queryKey: ['weather', mode, city?.lat ?? null, city?.lon ?? null],
    queryFn: async () => fetchForecast(await resolveCoords({ mode, city }, location), fetchImpl),
    staleTime: WEATHER_REFRESH_MS,
    refetchInterval: WEATHER_REFRESH_MS,
    retry: (failures, error) => !(error instanceof LocationUnavailableError) && failures < 2,
  })

  const forecast = query.data ?? null
  const updatedAt = forecast ? query.dataUpdatedAt : null
  const old = updatedAt !== null && now() - updatedAt > WEATHER_REFRESH_MS
  return {
    forecast,
    updatedAt,
    stale: forecast !== null && (query.isError || old),
    needsCity: query.error instanceof LocationUnavailableError,
  }
}
