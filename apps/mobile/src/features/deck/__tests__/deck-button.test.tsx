import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { notificationAsync, NotificationFeedbackType } from 'expo-haptics'
import { Alert } from 'react-native'
import type { AlertButton } from 'react-native'
import { RequestError } from '@/features/connection/connection-manager'
import { DeckButton, iconSizeFor } from '../deck-button'
import type { OpenAppRequest } from '../use-launch-app'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))

type OpenAppResult = Awaited<ReturnType<OpenAppRequest>>

const BUTTON = { id: 'b1', appId: 'chrome', appName: 'Google Chrome', label: 'Chrome' }

const deferred = () => {
  let resolve!: (value: OpenAppResult) => void
  const promise = new Promise<OpenAppResult>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

const setup = async ({ request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>(), online = true } = {}) => {
  const onEdit = jest.fn()
  const onRemove = jest.fn()
  await render(
    <DeckButton
      profileId="p1"
      button={BUTTON}
      online={online}
      onEdit={onEdit}
      onRemove={onRemove}
      request={request}
    />,
  )
  return { request, onEdit, onRemove }
}

const button = (value?: string) =>
  screen.getByRole('button', { name: 'Chrome', ...(value ? { value: { text: value } } : {}) })

const flush = () => act(async () => {})

beforeEach(() => {
  jest.useFakeTimers()
  jest.clearAllMocks()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('DeckButton', () => {
  it('opens the app: ok, success haptic, back to idle after 1.5s', async () => {
    const request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>()
    request.mockResolvedValue({ type: 'app.open.result', reqId: 'r1', ok: true })
    await setup({ request })

    await fireEvent.press(button())
    await flush()

    expect(request).toHaveBeenCalledWith('p1', { type: 'app.open', appId: 'chrome' })
    expect(button('Aberto')).toBeTruthy()
    expect(notificationAsync).toHaveBeenCalledWith(NotificationFeedbackType.Success)

    await act(async () => {
      jest.advanceTimersByTime(1500)
    })
    expect(screen.queryByRole('button', { name: 'Chrome', value: { text: 'Aberto' } })).toBeNull()
  })

  it('ignores taps while pending', async () => {
    const { promise, resolve } = deferred()
    const request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>(() => promise)
    await setup({ request })

    await fireEvent.press(button())
    await fireEvent.press(button())
    expect(screen.getByRole('button', { name: 'Chrome', busy: true })).toBeTruthy()

    resolve({ type: 'app.open.result', reqId: 'r1', ok: true })
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('shows error and error haptic when agent reports not_found', async () => {
    const request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>()
    request.mockResolvedValue({ type: 'app.open.result', reqId: 'r1', ok: false, error: 'not_found' })
    await setup({ request })

    await fireEvent.press(button())
    await flush()

    expect(button('Falha ao abrir')).toBeTruthy()
    expect(notificationAsync).toHaveBeenCalledWith(NotificationFeedbackType.Error)
  })

  it('shows error when request rejects with timeout', async () => {
    const request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>()
    request.mockRejectedValue(new RequestError('timeout'))
    await setup({ request })

    await fireEvent.press(button())
    await flush()

    expect(button('Falha ao abrir')).toBeTruthy()
  })

  it('is disabled and sends no request when offline', async () => {
    const { request } = await setup({ online: false })

    expect(screen.getByRole('button', { name: 'Chrome', disabled: true })).toBeTruthy()
    await fireEvent.press(button())
    await flush()

    expect(request).not.toHaveBeenCalled()
  })

  it('clears the reset timer on unmount', async () => {
    const request = jest.fn<ReturnType<OpenAppRequest>, Parameters<OpenAppRequest>>()
    request.mockResolvedValue({ type: 'app.open.result', reqId: 'r1', ok: true })
    const setTimeoutSpy = jest.spyOn(globalThis, 'setTimeout')
    const clearTimeoutSpy = jest.spyOn(globalThis, 'clearTimeout')
    await setup({ request })

    await fireEvent.press(button())
    await flush()
    const resetTimer = setTimeoutSpy.mock.results[
      setTimeoutSpy.mock.calls.findIndex(([, ms]) => ms === 1500)
    ].value
    await act(async () => {
      screen.unmount()
    })

    expect(clearTimeoutSpy).toHaveBeenCalledWith(resetTimer)
    setTimeoutSpy.mockRestore()
    clearTimeoutSpy.mockRestore()
  })

  it('long-press menu triggers onEdit and onRemove', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const { onEdit, onRemove } = await setup()

    await fireEvent(button(), 'longPress')

    const buttons = alert.mock.calls[0][2] as AlertButton[]
    const pick = (text: string) => buttons.find((b) => b.text === text)?.onPress?.()
    pick('Editar rótulo')
    pick('Remover')

    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onRemove).toHaveBeenCalledTimes(1)
    alert.mockRestore()
  })
})

describe('iconSizeFor', () => {
  it('shrinks the icon so the label fits in short slots, within 20–48 px', () => {
    expect(iconSizeFor(0)).toBe(48)
    expect(iconSizeFor(120)).toBe(48)
    expect(iconSizeFor(80)).toBe(40)
    expect(iconSizeFor(30)).toBe(20)
  })
})

describe('DeckButton icon size', () => {
  it('fits the icon to the measured slot height', async () => {
    await setup()
    await fireEvent(button(), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 140, height: 76 } },
    })
    expect(screen.getByTestId('app-icon-generic')).toHaveStyle({ width: 36, height: 36 })
  })
})
