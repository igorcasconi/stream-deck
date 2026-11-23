import type { NetworkInterfaceInfo } from 'node:os'
import { describe, expect, it } from 'vitest'
import { pickLanAddress } from '../src/network'

const ipv4 = (address: string, internal = false): NetworkInterfaceInfo => ({
  address,
  netmask: '255.255.255.0',
  family: 'IPv4',
  mac: '00:00:00:00:00:00',
  internal,
  cidr: `${address}/24`,
})

const ipv6 = (address: string): NetworkInterfaceInfo => ({
  address,
  netmask: 'ffff:ffff:ffff:ffff::',
  family: 'IPv6',
  mac: '00:00:00:00:00:00',
  internal: false,
  cidr: `${address}/64`,
  scopeid: 0,
})

const loopback = { lo0: [ipv4('127.0.0.1', true), ipv6('::1')] }

describe('pickLanAddress', () => {
  it('throws a clear error when only loopback exists', () => {
    expect(() => pickLanAddress(undefined, loopback)).toThrow(/--host/)
  })

  it('returns the override as-is', () => {
    expect(pickLanAddress('10.0.0.9', { en0: [ipv4('192.168.0.5')] })).toBe('10.0.0.9')
  })

  it('ignores virtual interfaces like vEthernet in favor of Wi-Fi', () => {
    const interfaces = {
      'vEthernet (WSL)': [ipv4('192.168.80.1')],
      'Wi-Fi': [ipv4('10.0.0.42')],
      docker0: [ipv4('172.17.0.1')],
      bridge100: [ipv4('192.168.64.1')],
    }
    expect(pickLanAddress(undefined, interfaces)).toBe('10.0.0.42')
  })

  it('prefers 192.168 over 10 over 172.16/12', () => {
    const interfaces = {
      en1: [ipv4('172.20.0.3')],
      en2: [ipv4('10.1.2.3')],
      en0: [ipv4('192.168.1.10')],
    }
    expect(pickLanAddress(undefined, interfaces)).toBe('192.168.1.10')
    expect(pickLanAddress(undefined, { en1: interfaces.en1, en2: interfaces.en2 })).toBe('10.1.2.3')
  })

  it('treats 172.32.x and public addresses as non-private', () => {
    const interfaces = { en0: [ipv4('172.32.0.1'), ipv4('8.8.8.8')], en1: [ipv4('172.31.255.1')] }
    expect(pickLanAddress(undefined, interfaces)).toBe('172.31.255.1')
    expect(() => pickLanAddress(undefined, { en0: interfaces.en0 })).toThrow()
  })

  it('ignores IPv6 addresses', () => {
    const interfaces = { ...loopback, en0: [ipv6('fe80::1'), ipv6('fd00::1'), ipv4('192.168.0.7')] }
    expect(pickLanAddress(undefined, interfaces)).toBe('192.168.0.7')
    expect(() => pickLanAddress(undefined, { en0: [ipv6('fd00::1')] })).toThrow()
  })
})
