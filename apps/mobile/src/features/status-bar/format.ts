const GB = 1024 ** 3
const MINUTE_MS = 60_000

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })
const timeFormatter = new Intl.DateTimeFormat('pt-BR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

export const formatPercent = (value: number) => `${Math.round(value)}%`

const toGb = (bytes: number) => (bytes / GB).toFixed(1)

export const ratioPercent = (part: number, total: number) => (total > 0 ? (part / total) * 100 : 0)

export const formatMemory = (used: number, total: number) =>
  `${toGb(used)} / ${toGb(total)} GB (${formatPercent(ratioPercent(used, total))})`

export const formatDate = (date: Date) => dateFormatter.format(date)

export const formatTime = (date: Date) => timeFormatter.format(date)

export const msUntilNextMinute = (now: number) => MINUTE_MS - (now % MINUTE_MS)
