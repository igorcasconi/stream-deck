import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import type { WeatherState } from '@/features/weather/use-weather'
import { useWeather } from '@/features/weather/use-weather'
import { weatherCondition } from '@/features/weather/wmo'
import { formatTime } from './format'

const degrees = (value: number) => `${Math.round(value)}°`

function WeatherContent({ forecast, updatedAt, stale, needsCity }: WeatherState) {
  if (needsCity && !forecast) return <Text className="text-neutral-400">Definir cidade</Text>
  if (!forecast) return <Text className="text-neutral-400">—</Text>

  const { icon } = weatherCondition(forecast.weatherCode)
  return (
    <View className="items-end">
      <View className="flex-row items-center gap-2">
        <Text className="text-xl">{icon}</Text>
        <Text className="text-xl font-semibold text-white">{degrees(forecast.temperature)}</Text>
        <Text className="text-neutral-400">
          {degrees(forecast.min)} / {degrees(forecast.max)}
        </Text>
      </View>
      {stale && updatedAt !== null && (
        <Text className="text-xs text-amber-400">
          atualizado às {formatTime(new Date(updatedAt))}
        </Text>
      )}
    </View>
  )
}

export function WeatherView(state: WeatherState) {
  const condition = state.forecast ? weatherCondition(state.forecast.weatherCode).label : 'Clima'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={condition}
      accessibilityHint="Abre as configurações de clima"
      onPress={() => router.push('/settings')}
      className="rounded-lg px-2 py-1 active:bg-neutral-900"
    >
      <WeatherContent {...state} />
    </Pressable>
  )
}

export function WeatherWidget() {
  return <WeatherView {...useWeather()} />
}
