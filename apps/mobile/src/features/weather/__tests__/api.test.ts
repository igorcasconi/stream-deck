import { cityUrl, fetchForecast, forecastUrl, searchCity } from '../api'
import { weatherCondition } from '../wmo'

const forecastBody = {
  current: { temperature_2m: 23.4, weather_code: 3 },
  daily: { temperature_2m_min: [17.1], temperature_2m_max: [28.9] },
}

const jsonResponse = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body }) as Response

describe('Open-Meteo api', () => {
  it('builds the forecast URL with the design params', () => {
    const url = new URL(forecastUrl({ lat: -23.55, lon: -46.63 }))
    expect(`${url.origin}${url.pathname}`).toBe('https://api.open-meteo.com/v1/forecast')
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '-23.55',
      longitude: '-46.63',
      current: 'temperature_2m,weather_code',
      daily: 'temperature_2m_max,temperature_2m_min',
      timezone: 'auto',
      forecast_days: '1',
    })
  })

  it('parses current + daily into a forecast', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(forecastBody))
    await expect(fetchForecast({ lat: 1, lon: 2 }, fetchImpl)).resolves.toEqual({
      temperature: 23.4,
      weatherCode: 3,
      min: 17.1,
      max: 28.9,
    })
  })

  it('rejects on HTTP errors and malformed bodies', async () => {
    await expect(
      fetchForecast({ lat: 1, lon: 2 }, async () => jsonResponse({}, 500)),
    ).rejects.toThrow(/500/)
    await expect(
      fetchForecast({ lat: 1, lon: 2 }, async () => jsonResponse({ current: {} })),
    ).rejects.toThrow()
  })

  it('searches cities in pt and maps region; no results → empty', async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({
          results: [
            {
              name: 'Campinas',
              latitude: -22.9,
              longitude: -47.06,
              admin1: 'São Paulo',
              country: 'Brasil',
            },
            { name: 'Broken' },
          ],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ generationtime_ms: 0.1 }))

    await expect(searchCity(' Campinas ', fetchImpl)).resolves.toEqual([
      { name: 'Campinas', region: 'São Paulo, Brasil', lat: -22.9, lon: -47.06 },
    ])
    expect(fetchImpl).toHaveBeenCalledWith(cityUrl('Campinas'))
    expect(new URL(cityUrl('x')).searchParams.get('language')).toBe('pt')
    await expect(searchCity('Nowhere', fetchImpl)).resolves.toEqual([])
  })

  it('skips the request for queries shorter than 2 chars', async () => {
    const fetchImpl = jest.fn()
    await expect(searchCity(' a ', fetchImpl)).resolves.toEqual([])
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('maps WMO codes to icon + label, unknown code to a fallback', () => {
    expect(weatherCondition(0).label).toBe('Céu limpo')
    expect(weatherCondition(63).label).toBe('Chuva')
    expect(weatherCondition(95).label).toBe('Tempestade')
    expect(weatherCondition(1234).label).toBe('Condição desconhecida')
  })
})
