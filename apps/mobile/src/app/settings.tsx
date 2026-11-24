import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { FlatList, Linking, Pressable, Text, TextInput, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'
import type { City } from '@/features/weather/api'
import { searchCity } from '@/features/weather/api'
import type { WeatherMode } from '@/features/weather/settings-store'
import { useWeatherSettings } from '@/features/weather/settings-store'

const OPEN_METEO_URL = 'https://open-meteo.com/'

const goBack = () => {
  if (router.canGoBack()) return router.back()
  router.replace('/')
}

const cityLabel = ({ name, region }: City) => (region ? `${name} — ${region}` : name)

function ModeOption({ mode, label }: { mode: WeatherMode; label: string }) {
  const selected = useWeatherSettings((s) => s.mode === mode)
  const city = useWeatherSettings((s) => s.city)
  const setGpsMode = useWeatherSettings((s) => s.setGpsMode)
  const setCity = useWeatherSettings((s) => s.setCity)
  const disabled = mode === 'city' && !city

  const select = () => {
    if (mode === 'gps') return setGpsMode()
    if (city) setCity(city)
  }

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={select}
      className={`rounded-full px-4 py-2 ${selected ? 'bg-neutral-100' : 'bg-neutral-800'} ${disabled ? 'opacity-40' : ''}`}
    >
      <Text className={selected ? 'font-semibold text-neutral-950' : 'text-white'}>{label}</Text>
    </Pressable>
  )
}

function CitySearch() {
  const setCity = useWeatherSettings((s) => s.setCity)
  const [query, setQuery] = useState('')
  const search = useMutation({ mutationFn: (name: string) => searchCity(name) })
  const results = search.data ?? []
  const noMatches = search.isSuccess && results.length === 0

  return (
    <View className="flex-1 gap-3">
      <View className="flex-row gap-3">
        <TextInput
          accessibilityLabel="Cidade"
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => search.mutate(query)}
          placeholder="Buscar cidade"
          placeholderTextColor="#737373"
          returnKeyType="search"
          className="flex-1 rounded-lg bg-neutral-900 px-4 py-3 text-white"
        />
        <ActionButton label="Buscar" onPress={() => search.mutate(query)} />
      </View>
      {search.isPending && <Text className="text-neutral-400">Buscando…</Text>}
      {search.isError && (
        <Text className="text-red-400">Não foi possível buscar. Confira a internet.</Text>
      )}
      {noMatches && <Text className="text-neutral-400">Nenhuma cidade encontrada</Text>}
      <FlatList
        data={results}
        keyExtractor={(city) => `${city.lat},${city.lon}`}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => setCity(item)}
            className="rounded-lg px-4 py-3 active:bg-neutral-800"
          >
            <Text className="text-white">{cityLabel(item)}</Text>
          </Pressable>
        )}
      />
    </View>
  )
}

export default function SettingsScreen() {
  const city = useWeatherSettings((s) => s.city)

  return (
    <View className="flex-1 flex-row gap-8 bg-neutral-950 p-6">
      <View className="w-80 gap-4">
        <Text className="text-2xl font-bold text-white">Clima</Text>
        <Text className="text-neutral-400">Localização usada para a previsão</Text>
        <View className="flex-row gap-2">
          <ModeOption mode="gps" label="GPS" />
          <ModeOption mode="city" label="Cidade" />
        </View>
        <Text className="text-neutral-300">Cidade salva: {city ? cityLabel(city) : 'nenhuma'}</Text>
        <Text className="text-xs text-neutral-500">
          Sem permissão de localização, o app usa a cidade salva.
        </Text>
        <View className="flex-1" />
        <Pressable accessibilityRole="link" onPress={() => Linking.openURL(OPEN_METEO_URL)}>
          <Text className="text-xs text-neutral-500 underline">
            Dados de clima: Open-Meteo.com (CC BY 4.0)
          </Text>
        </Pressable>
        <ActionButton label="Voltar" onPress={goBack} />
      </View>
      <CitySearch />
    </View>
  )
}
