import { act, render, screen } from '@testing-library/react-native'
import { Clock } from '../clock'

describe('Clock', () => {
  beforeEach(() => {
    jest.useFakeTimers()
    jest.setSystemTime(new Date(2026, 10, 24, 12, 34, 50))
  })

  afterEach(() => jest.useRealTimers())

  it('shows date and 24h time', async () => {
    await render(<Clock />)
    expect(screen.getByText('12:34')).toBeTruthy()
    expect(screen.getByText('24/11')).toBeTruthy()
  })

  it('updates at the minute rollover', async () => {
    await render(<Clock />)
    await act(async () => {
      jest.advanceTimersByTime(9_999)
    })
    expect(screen.getByText('12:34')).toBeTruthy()
    await act(async () => {
      jest.advanceTimersByTime(1)
    })
    expect(screen.getByText('12:35')).toBeTruthy()
    await act(async () => {
      jest.advanceTimersByTime(60_000)
    })
    expect(screen.getByText('12:36')).toBeTruthy()
  })

  it('clears its timer on unmount', async () => {
    const clearSpy = jest.spyOn(globalThis, 'clearTimeout')
    const { unmount } = await render(<Clock />)
    await unmount()
    expect(clearSpy).toHaveBeenCalled()
    clearSpy.mockRestore()
  })
})
