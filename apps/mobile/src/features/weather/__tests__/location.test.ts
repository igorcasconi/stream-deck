import type { LocationApi } from '../location'
import { LocationUnavailableError, resolveCoords } from '../location'

const CITY = { name: 'Campinas', region: 'São Paulo, Brasil', lat: -22.9, lon: -47.06 }
const position = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } })

const fakeLocation = ({ granted = true, lastKnown = position(1, 2) as unknown } = {}) =>
  ({
    requestForegroundPermissionsAsync: jest.fn(async () => ({ granted })),
    getLastKnownPositionAsync: jest.fn(async () => lastKnown),
    getCurrentPositionAsync: jest.fn(async () => position(3, 4)),
  }) as unknown as jest.Mocked<LocationApi>

describe('resolveCoords', () => {
  it('gps granted → last known position', async () => {
    await expect(resolveCoords({ mode: 'gps', city: null }, fakeLocation())).resolves.toEqual({
      lat: 1,
      lon: 2,
    })
  })

  it('gps granted without last known → current position', async () => {
    const location = fakeLocation({ lastKnown: null })
    await expect(resolveCoords({ mode: 'gps', city: null }, location)).resolves.toEqual({
      lat: 3,
      lon: 4,
    })
  })

  it('gps denied → saved city, or LocationUnavailableError without one', async () => {
    const location = fakeLocation({ granted: false })
    await expect(resolveCoords({ mode: 'gps', city: CITY }, location)).resolves.toBe(CITY)
    await expect(resolveCoords({ mode: 'gps', city: null }, location)).rejects.toBeInstanceOf(
      LocationUnavailableError,
    )
  })

  it('city mode never asks for location permission', async () => {
    const location = fakeLocation()
    await expect(resolveCoords({ mode: 'city', city: CITY }, location)).resolves.toBe(CITY)
    expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled()
  })
})
