import { chartPaths } from '../chart-path'

const size = { width: 290, height: 100 }

describe('chartPaths', () => {
  it('needs at least two values and a measured size', () => {
    expect(chartPaths([], size)).toEqual({ line: '', area: '' })
    expect(chartPaths([50], size)).toEqual({ line: '', area: '' })
    expect(chartPaths([10, 20], { width: 0, height: 100 })).toEqual({ line: '', area: '' })
  })

  it('anchors the newest value on the right edge of a 30-slot timeline', () => {
    // 290 px / 29 gaps = 10 px per sample
    expect(chartPaths([0, 50, 100], size)).toEqual({
      line: 'M270 100 L280 50 L290 0',
      area: 'M270 100 L280 50 L290 0 L290 100 L270 100 Z',
    })
  })

  it('clamps values outside 0–max', () => {
    expect(chartPaths([-5, 150], size).line).toBe('M280 100 L290 0')
  })

  it('keeps only the last `slots` values, spanning the full width', () => {
    const values = Array.from({ length: 35 }, (_, i) => i)
    expect(chartPaths(values, size).line.startsWith('M0 95')).toBe(true)
  })
})
