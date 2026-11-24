export interface Coords {
  lat: number
  lon: number
}

export interface Forecast {
  temperature: number
  weatherCode: number
  min: number
  max: number
}

export interface City extends Coords {
  name: string
  /** State/region + country, for telling same-named cities apart. */
  region: string
}

type Fetch = typeof fetch

const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search'

const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

const getJson = async (url: string, fetchImpl: Fetch): Promise<unknown> => {
  const response = await fetchImpl(url)
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`)
  return response.json()
}

export const forecastUrl = ({ lat, lon }: Coords): string => {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: 'temperature_2m,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    forecast_days: '1',
  })
  return `${FORECAST_URL}?${params}`
}

export const cityUrl = (name: string): string => {
  const params = new URLSearchParams({ name, count: '5', language: 'pt', format: 'json' })
  return `${GEOCODING_URL}?${params}`
}

interface ForecastResponse {
  current?: { temperature_2m?: unknown; weather_code?: unknown }
  daily?: { temperature_2m_min?: unknown[]; temperature_2m_max?: unknown[] }
}

export const parseForecast = (body: unknown): Forecast => {
  const { current, daily } = (body ?? {}) as ForecastResponse
  const forecast = {
    temperature: current?.temperature_2m,
    weatherCode: current?.weather_code,
    min: daily?.temperature_2m_min?.[0],
    max: daily?.temperature_2m_max?.[0],
  }
  if (!Object.values(forecast).every(isNumber)) throw new Error('Unexpected Open-Meteo forecast')
  return forecast as Forecast
}

interface GeocodingResult {
  name?: unknown
  latitude?: unknown
  longitude?: unknown
  admin1?: unknown
  country?: unknown
}

const toCity = ({ name, latitude, longitude, admin1, country }: GeocodingResult): City | null => {
  if (typeof name !== 'string' || !isNumber(latitude) || !isNumber(longitude)) return null
  const region = [admin1, country].filter((part) => typeof part === 'string').join(', ')
  return { name, region, lat: latitude, lon: longitude }
}

/** No matches → Open-Meteo omits `results`. */
export const parseCities = (body: unknown): City[] => {
  const { results } = (body ?? {}) as { results?: GeocodingResult[] }
  return (results ?? []).map(toCity).filter((city): city is City => city !== null)
}

export const fetchForecast = async (coords: Coords, fetchImpl: Fetch = fetch) =>
  parseForecast(await getJson(forecastUrl(coords), fetchImpl))

export const searchCity = async (name: string, fetchImpl: Fetch = fetch): Promise<City[]> => {
  const query = name.trim()
  if (query.length < 2) return []
  return parseCities(await getJson(cityUrl(query), fetchImpl))
}
