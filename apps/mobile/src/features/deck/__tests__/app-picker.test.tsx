import type { AppEntry } from '@stream-deck/shared'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { AppsListRequest } from '../app-picker'
import { AppPicker } from '../app-picker'

jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))

const apps: AppEntry[] = [
  { id: 'safari', name: 'Safari' },
  { id: 'music', name: 'Música' },
]

const deferred = () => {
  const handlers: {
    resolve: (value: { apps: AppEntry[] }) => void
    reject: (error: Error) => void
  } = { resolve: () => {}, reject: () => {} }
  const promise = new Promise<{ apps: AppEntry[] }>((resolve, reject) => {
    handlers.resolve = resolve
    handlers.reject = reject
  })
  return { promise, ...handlers }
}

const renderPicker = (request: AppsListRequest, onSelect = jest.fn()) =>
  render(
    <AppPicker visible profileId="p1" onSelect={onSelect} onClose={jest.fn()} request={request} />,
  )

describe('AppPicker', () => {
  it('shows loading then the app list', async () => {
    const pending = deferred()
    const request = jest.fn<ReturnType<AppsListRequest>, Parameters<AppsListRequest>>(
      () => pending.promise,
    )
    await renderPicker(request)

    expect(request).toHaveBeenCalledWith('p1', { type: 'apps.list' })
    expect(screen.getByTestId('app-picker-loading')).toBeOnTheScreen()

    await act(async () => pending.resolve({ apps }))

    expect(screen.queryByTestId('app-picker-loading')).toBeNull()
    expect(screen.getByText('Safari')).toBeOnTheScreen()
    expect(screen.getByText('Música')).toBeOnTheScreen()
  })

  it('shows error and retries', async () => {
    const request = jest
      .fn<ReturnType<AppsListRequest>, Parameters<AppsListRequest>>()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValueOnce({ apps })
    await renderPicker(request)
    await act(async () => {})

    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar os apps.')

    await fireEvent.press(screen.getByText('Tentar novamente'))

    expect(request).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Safari')).toBeOnTheScreen()
  })

  it('shows empty message when agent returns no apps', async () => {
    await renderPicker(() => Promise.resolve({ apps: [] }))
    await act(async () => {})

    expect(screen.getByText('Nenhum app encontrado')).toBeOnTheScreen()
  })

  it('filters by search and calls onSelect on tap', async () => {
    const onSelect = jest.fn()
    await renderPicker(() => Promise.resolve({ apps }), onSelect)
    await act(async () => {})

    await fireEvent.changeText(screen.getByPlaceholderText('Buscar app'), 'musica')
    expect(screen.queryByText('Safari')).toBeNull()

    await fireEvent.press(screen.getByText('Música'))
    expect(onSelect).toHaveBeenCalledWith(apps[1])
  })

  it('renders 500 apps virtualized without error', async () => {
    const many = Array.from({ length: 500 }, (_, i) => ({ id: `app-${i}`, name: `App ${i}` }))
    await renderPicker(() => Promise.resolve({ apps: many }))
    await act(async () => {})

    expect(screen.getByText('App 0')).toBeOnTheScreen()
    expect(screen.queryByText('App 499')).toBeNull()
  })
})
