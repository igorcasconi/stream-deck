import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os'

export type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>

const VIRTUAL_NAMES = ['vethernet', 'virtualbox', 'vmware', 'utun', 'docker', 'bridge']

const isVirtual = (name: string): boolean => {
  const lower = name.toLowerCase()
  return VIRTUAL_NAMES.some((virtual) => lower.includes(virtual))
}

// Lower is better; null = not a private IPv4 range
const privateRank = (address: string): number | null => {
  const [a, b = -1] = address.split('.').map(Number)
  if (a === 192 && b === 168) return 0
  if (a === 10) return 1
  if (a === 172 && b >= 16 && b <= 31) return 2
  return null
}

export const pickLanAddress = (
  override?: string,
  interfaces: Interfaces = networkInterfaces(),
): string => {
  if (override) return override
  const [best] = Object.entries(interfaces)
    .filter(([name]) => !isVirtual(name))
    .flatMap(([, infos = []]) => infos)
    .filter((info) => info.family === 'IPv4' && !info.internal)
    .map(({ address }) => ({ address, rank: privateRank(address) }))
    .filter((candidate): candidate is { address: string; rank: number } => candidate.rank !== null)
    .sort((x, y) => x.rank - y.rank)
  if (!best) {
    throw new Error('No private LAN IPv4 address found. Connect to a network or pass --host <IP>.')
  }
  return best.address
}
