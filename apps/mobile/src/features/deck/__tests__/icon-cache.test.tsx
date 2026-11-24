import { render, screen, waitFor } from '@testing-library/react-native'
import { useConnectionStore } from '@/features/connection/store'
import { AppIcon } from '../app-icon'
import type { IconRequest } from '../icon-cache'
import { iconStorage, loadIcon, readIcon, removeProfileIcons } from '../icon-cache'

const PNG = 'iVBORw0KGgo='

const iconRequest = (png: string | null = PNG) =>
  jest.fn<ReturnType<IconRequest>, Parameters<IconRequest>>(async () => ({ png }))

beforeEach(() => {
  iconStorage.clearAll()
  useConnectionStore.setState({ connections: {} })
  useConnectionStore.getState().setStatus('p1', 'online')
})

describe('icon cache', () => {
  it('fetches once, stores per profile + app, then serves the cache without requests', async () => {
    const request = iconRequest()

    await expect(loadIcon('p1', 'com.apple.Safari', request)).resolves.toBe(PNG)
    await expect(loadIcon('p1', 'com.apple.Safari', request)).resolves.toBe(PNG)

    expect(request.mock.calls).toEqual([['p1', { type: 'app.icon', appId: 'com.apple.Safari' }]])
    expect(readIcon('p1', 'com.apple.Safari')).toBe(PNG)
    expect(readIcon('p2', 'com.apple.Safari')).toBeNull()
  })

  it('shares one in-flight request between concurrent callers', async () => {
    const request = iconRequest()
    const [a, b] = await Promise.all([loadIcon('p1', 'x', request), loadIcon('p1', 'x', request)])
    expect([a, b]).toEqual([PNG, PNG])
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('does not cache a missing icon or a failed request', async () => {
    await expect(loadIcon('p1', 'x', iconRequest(null))).resolves.toBeNull()
    await expect(
      loadIcon('p1', 'x', jest.fn().mockRejectedValue(new Error('timeout'))),
    ).resolves.toBeNull()
    expect(readIcon('p1', 'x')).toBeNull()
  })
})

describe('removeProfileIcons', () => {
  it("drops only the deleted profile's icons", () => {
    iconStorage.set('p1:a', PNG)
    iconStorage.set('p1:b', PNG)
    iconStorage.set('p10:a', PNG)
    iconStorage.set('p2:a', PNG)

    removeProfileIcons('p1')

    expect(iconStorage.getAllKeys().sort()).toEqual(['p10:a', 'p2:a'])
  })
})

describe('AppIcon', () => {
  it('renders the real icon once loaded', async () => {
    await render(
      <AppIcon profileId="p1" appId="x" name="Safari" size={32} request={iconRequest()} />,
    )
    await waitFor(() => expect(screen.getByTestId('app-icon-image')).toBeTruthy())
  })

  it('cache hit renders immediately without a request', async () => {
    iconStorage.set('p1:x', PNG)
    const request = iconRequest()
    await render(<AppIcon profileId="p1" appId="x" name="Safari" size={32} request={request} />)
    expect(screen.getByTestId('app-icon-image')).toBeTruthy()
    expect(request).not.toHaveBeenCalled()
  })

  it('png null → generic icon with the first letter', async () => {
    const request = iconRequest(null)
    await render(<AppIcon profileId="p1" appId="x" name="safari" size={32} request={request} />)
    await waitFor(() => expect(request).toHaveBeenCalled())
    expect(screen.getByTestId('app-icon-generic')).toBeTruthy()
    expect(screen.getByText('S')).toBeTruthy()
  })

  it('offline: generic icon and no request', async () => {
    useConnectionStore.getState().setStatus('p1', 'offline')
    const request = iconRequest()
    await render(<AppIcon profileId="p1" appId="x" name="Safari" size={32} request={request} />)
    expect(screen.getByTestId('app-icon-generic')).toBeTruthy()
    expect(request).not.toHaveBeenCalled()
  })
})
