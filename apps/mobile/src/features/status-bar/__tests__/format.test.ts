import { formatMemory, formatPercent, msUntilNextMinute } from '../format'

const GB = 1024 ** 3

describe('status-bar format', () => {
  it('formats percent rounded with % suffix', () => {
    expect(formatPercent(42.4)).toBe('42%')
    expect(formatPercent(7.5)).toBe('8%')
  })

  it('formats memory bytes as GB with 1 decimal and usage percent', () => {
    expect(formatMemory(7.84 * GB, 16 * GB)).toBe('7.8 / 16.0 GB (49%)')
  })

  it('reports 0% when total memory is 0', () => {
    expect(formatMemory(0, 0)).toBe('0.0 / 0.0 GB (0%)')
  })

  it('computes ms until next minute boundary', () => {
    expect(msUntilNextMinute(Date.UTC(2026, 0, 1, 12, 34, 50))).toBe(10_000)
  })
})
