import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useCameraPermissions } from 'expo-camera'
import { router } from 'expo-router'
import { Linking } from 'react-native'
import PairScreen from '@/app/pair'
import type { PairResult } from '@/features/connection/pair-flow'
import { pairFromQr } from '@/features/connection/pair-flow'

type ScanHandler = (result: { type: string; data: string }) => void

const camera: { onBarcodeScanned?: ScanHandler; barcodeTypes?: string[] } = {}

jest.mock('expo-camera', () => {
  const { View } = jest.requireActual('react-native')
  return {
    useCameraPermissions: jest.fn(),
    CameraView: (props: {
      onBarcodeScanned?: ScanHandler
      barcodeScannerSettings?: { barcodeTypes: string[] }
    }) => {
      camera.onBarcodeScanned = props.onBarcodeScanned
      camera.barcodeTypes = props.barcodeScannerSettings?.barcodeTypes
      return <View testID="camera" />
    },
  }
})
jest.mock('expo-router', () => ({
  router: { canGoBack: jest.fn(() => true), back: jest.fn(), replace: jest.fn() },
}))
jest.mock('@/features/connection/pair-flow', () => ({ pairFromQr: jest.fn() }))

const mockPermission = (status: 'granted' | 'denied' | 'undetermined') => {
  const request = jest.fn()
  jest
    .mocked(useCameraPermissions)
    .mockReturnValue([
      { status, granted: status === 'granted', canAskAgain: true, expires: 'never' } as never,
      request,
      jest.fn(),
    ])
  return request
}

const deferred = () => {
  let resolve: (result: PairResult) => void = () => {}
  const promise = new Promise<PairResult>((r) => (resolve = r))
  jest.mocked(pairFromQr).mockReturnValue(promise)
  return resolve
}

const scan = (data: string) =>
  act(async () => {
    camera.onBarcodeScanned?.({ type: 'qr', data })
  })

beforeEach(() => jest.clearAllMocks())

describe('PairScreen', () => {
  it('scans QR codes only and navigates back after a successful pairing', async () => {
    mockPermission('granted')
    jest.mocked(pairFromQr).mockResolvedValue({ ok: true, profileId: 'p1' })
    await render(<PairScreen />)

    expect(camera.barcodeTypes).toEqual(['qr'])
    await scan('valid-qr')

    expect(pairFromQr).toHaveBeenCalledWith('valid-qr')
    expect(router.back).toHaveBeenCalled()
  })

  it('replaces to home when there is no screen to go back to', async () => {
    mockPermission('granted')
    jest.mocked(router.canGoBack).mockReturnValueOnce(false)
    jest.mocked(pairFromQr).mockResolvedValue({ ok: true, profileId: 'p1' })
    await render(<PairScreen />)

    await scan('valid-qr')

    expect(router.replace).toHaveBeenCalledWith('/')
  })

  it('shows loading and ignores duplicate scans while pairing', async () => {
    mockPermission('granted')
    const resolve = deferred()
    await render(<PairScreen />)

    await scan('qr-1')
    await scan('qr-1')
    await scan('qr-2')

    expect(screen.getByText('Conectando ao computador…')).toBeTruthy()
    expect(pairFromQr).toHaveBeenCalledTimes(1)
    await act(async () => resolve({ ok: true, profileId: 'p1' }))
    expect(router.back).toHaveBeenCalledTimes(1)
  })

  it('invalid QR shows an error, stays locked, and allows retry', async () => {
    mockPermission('granted')
    jest.mocked(pairFromQr).mockResolvedValue({ ok: false, error: 'invalid_qr' })
    await render(<PairScreen />)

    await scan('garbage')
    expect(screen.getByText(/QR não reconhecido/)).toBeTruthy()
    await scan('garbage')
    expect(pairFromQr).toHaveBeenCalledTimes(1)

    await fireEvent.press(screen.getByText('Escanear novamente'))
    await scan('garbage')
    expect(pairFromQr).toHaveBeenCalledTimes(2)
    expect(router.back).not.toHaveBeenCalled()
  })

  it.each([
    ['unauthorized', /Token inválido — re-escaneie o QR atual do agente/],
    ['unreachable', /mesmo Wi-Fi e se o agente está rodando/],
    ['timeout', /não respondeu a tempo/],
    ['protocol_mismatch', /incompatível/],
  ] as const)('%s shows its pt-BR message', async (error, message) => {
    mockPermission('granted')
    jest.mocked(pairFromQr).mockResolvedValue({ ok: false, error })
    await render(<PairScreen />)

    await scan('qr')

    expect(screen.getByText(message)).toBeTruthy()
  })

  it('requests permission on mount when undetermined', async () => {
    const request = mockPermission('undetermined')
    await render(<PairScreen />)

    expect(request).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('camera')).toBeNull()
  })

  it('permission denied explains and opens settings', async () => {
    const request = mockPermission('denied')
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue()
    await render(<PairScreen />)

    expect(request).not.toHaveBeenCalled()
    expect(screen.queryByTestId('camera')).toBeNull()
    expect(screen.getByText(/escanear o QR de pareamento/)).toBeTruthy()
    await fireEvent.press(screen.getByText('Abrir configurações'))
    expect(openSettings).toHaveBeenCalled()
  })
})
