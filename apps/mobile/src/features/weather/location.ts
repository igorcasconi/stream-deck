import * as Location from 'expo-location'
import type { Coords } from './api'
import type { WeatherSettings } from './settings-store'

/** No GPS permission and no saved city: the user must pick a city in Settings. */
export class LocationUnavailableError extends Error {
  constructor() {
    super('Location unavailable: grant location access or choose a city')
    this.name = 'LocationUnavailableError'
  }
}

export type LocationApi = Pick<
  typeof Location,
  'requestForegroundPermissionsAsync' | 'getLastKnownPositionAsync' | 'getCurrentPositionAsync'
>

const savedCity = ({ city }: WeatherSettings): Coords => {
  if (!city) throw new LocationUnavailableError()
  return city
}

// Last known position is instant and good enough for weather; a fresh fix can take seconds
const gpsCoords = async (location: LocationApi): Promise<Coords> => {
  const position =
    (await location.getLastKnownPositionAsync()) ?? (await location.getCurrentPositionAsync())
  return { lat: position.coords.latitude, lon: position.coords.longitude }
}

export const resolveCoords = async (
  settings: WeatherSettings,
  location: LocationApi = Location,
): Promise<Coords> => {
  if (settings.mode === 'city') return savedCity(settings)
  const { granted } = await location.requestForegroundPermissionsAsync()
  if (!granted) return savedCity(settings)
  return gpsCoords(location)
}
