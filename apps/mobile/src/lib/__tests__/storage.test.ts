import { storage, zustandStorage } from '@/lib/storage'

describe('zustandStorage', () => {
  beforeEach(() => storage.clearAll())

  it('returns null for missing keys', () => {
    expect(zustandStorage.getItem('missing')).toBeNull()
  })

  it('writes values readable through the adapter and MMKV', () => {
    zustandStorage.setItem('key', 'value')
    expect(zustandStorage.getItem('key')).toBe('value')
    expect(storage.getString('key')).toBe('value')
  })

  it('removes values', () => {
    zustandStorage.setItem('key', 'value')
    zustandStorage.removeItem('key')
    expect(zustandStorage.getItem('key')).toBeNull()
  })
})
