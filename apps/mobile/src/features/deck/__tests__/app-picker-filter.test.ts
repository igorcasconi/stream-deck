import { filterApps } from '../app-picker-filter'

const apps = [
  { id: 'safari', name: 'Safari' },
  { id: 'music', name: 'Música' },
  { id: 'code', name: 'Visual Studio Code' },
]

describe('filterApps', () => {
  it('returns all apps for blank query', () => {
    expect(filterApps(apps, '  ')).toBe(apps)
  })

  it.each(['safári', 'SAFARI', 'saf'])('matches Safari for %p', (query) => {
    expect(filterApps(apps, query).map((app) => app.id)).toEqual(['safari'])
  })

  it('matches accented name with unaccented query', () => {
    expect(filterApps(apps, 'musica').map((app) => app.id)).toEqual(['music'])
  })

  it('returns empty when nothing matches', () => {
    expect(filterApps(apps, 'xyz')).toEqual([])
  })
})
