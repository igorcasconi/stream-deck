export interface WeatherCondition {
  icon: string
  label: string
}

// WMO weather interpretation codes, as returned by Open-Meteo's `weather_code`
const CONDITIONS: readonly [codes: readonly number[], condition: WeatherCondition][] = [
  [[0], { icon: '☀️', label: 'Céu limpo' }],
  [[1, 2], { icon: '🌤️', label: 'Parcialmente nublado' }],
  [[3], { icon: '☁️', label: 'Nublado' }],
  [[45, 48], { icon: '🌫️', label: 'Neblina' }],
  [[51, 53, 55, 56, 57], { icon: '🌦️', label: 'Garoa' }],
  [[61, 63, 65, 66, 67, 80, 81, 82], { icon: '🌧️', label: 'Chuva' }],
  [[71, 73, 75, 77, 85, 86], { icon: '❄️', label: 'Neve' }],
  [[95, 96, 99], { icon: '⛈️', label: 'Tempestade' }],
]

const UNKNOWN: WeatherCondition = { icon: '🌡️', label: 'Condição desconhecida' }

export const weatherCondition = (code: number): WeatherCondition =>
  CONDITIONS.find(([codes]) => codes.includes(code))?.[1] ?? UNKNOWN
