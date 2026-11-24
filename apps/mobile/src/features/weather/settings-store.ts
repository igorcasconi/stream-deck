import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { zustandStorage } from '@/lib/storage'
import type { City } from './api'

export type WeatherMode = 'gps' | 'city'

export interface WeatherSettings {
  mode: WeatherMode
  city: City | null
}

interface WeatherSettingsActions {
  setGpsMode: () => void
  /** Picking a city switches to city mode. */
  setCity: (city: City) => void
}

export const WEATHER_SETTINGS_STORAGE_KEY = 'weather-settings'

export const useWeatherSettings = create<WeatherSettings & WeatherSettingsActions>()(
  persist(
    (set) => ({
      mode: 'gps',
      city: null,
      setGpsMode: () => set({ mode: 'gps' }),
      setCity: (city) => set({ mode: 'city', city }),
    }),
    {
      name: WEATHER_SETTINGS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => zustandStorage),
      partialize: ({ mode, city }): WeatherSettings => ({ mode, city }),
    },
  ),
)
