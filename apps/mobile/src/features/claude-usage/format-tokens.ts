const UNITS = [
  { suffix: 'k', size: 1e3 },
  { suffix: 'M', size: 1e6 },
  { suffix: 'B', size: 1e9 },
] as const

// One decimal; dividing by size/10 first keeps e.g. 1050 → 10.5 exact before rounding
const oneDecimal = (tokens: number, size: number) => Math.round(tokens / (size / 10)) / 10

/** 850, 1k, 10.5k, 1.2M: one decimal at most, `.` as separator whatever the locale. */
export const formatTokens = (tokens: number): string => {
  const index = UNITS.findLastIndex((unit) => tokens >= unit.size)
  if (index === -1) return String(Math.round(tokens))
  const unit = UNITS[index]
  const value = oneDecimal(tokens, unit.size)
  const next = UNITS[index + 1]
  // 999.95k rounds to 1000k: show 1M instead
  if (value >= 1000 && next) return `${oneDecimal(tokens, next.size)}${next.suffix}`
  return `${value}${unit.suffix}`
}
