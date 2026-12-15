import { formatTokens } from '../format-tokens'

describe('formatTokens', () => {
  it.each([
    [0, '0'],
    [850, '850'],
    [999, '999'],
    [1000, '1k'],
    [1049, '1k'],
    [1050, '1.1k'],
    [10_000, '10k'],
    [10_500, '10.5k'],
    [999_949, '999.9k'],
    [999_950, '1M'],
    [1_200_000, '1.2M'],
    [2_500_000_000, '2.5B'],
  ])('%i → %s', (tokens, expected) => {
    expect(formatTokens(tokens)).toBe(expected)
  })
})
