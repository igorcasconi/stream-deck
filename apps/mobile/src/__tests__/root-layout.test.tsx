import { render, screen } from '@testing-library/react-native'
import { setVisibilityAsync } from 'expo-navigation-bar'
import { useKeepAwake } from 'expo-keep-awake'
import { setStatusBarHidden } from 'expo-status-bar'
import { AppState, type AppStateStatus } from 'react-native'
import RootLayout from '@/app/_layout'

jest.mock('@/global.css', () => ({}))
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }))
jest.mock('expo-navigation-bar', () => ({ setVisibilityAsync: jest.fn(() => Promise.resolve()) }))
jest.mock('expo-status-bar', () => ({ StatusBar: () => null, setStatusBarHidden: jest.fn() }))
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    DarkTheme: { dark: true, colors: {} },
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
    Stack: () => <Text>stack</Text>,
  }
})

const captureAppStateListener = () => {
  const listeners: ((state: AppStateStatus) => void)[] = []
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    listeners.push(listener)
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>
  })
  return (state: AppStateStatus) => listeners.forEach((listener) => listener(state))
}

describe('RootLayout', () => {
  beforeEach(() => jest.clearAllMocks())

  it('renders the stack', async () => {
    await render(<RootLayout />)
    expect(screen.getByText('stack')).toBeTruthy()
  })

  it('keeps the screen awake', async () => {
    await render(<RootLayout />)
    expect(useKeepAwake).toHaveBeenCalled()
  })

  it('hides the system bars on mount and again when the app becomes active', async () => {
    const emit = captureAppStateListener()
    await render(<RootLayout />)
    expect(setVisibilityAsync).toHaveBeenCalledTimes(1)
    expect(setVisibilityAsync).toHaveBeenLastCalledWith('hidden')
    expect(setStatusBarHidden).toHaveBeenCalledTimes(1)

    emit('background')
    expect(setVisibilityAsync).toHaveBeenCalledTimes(1)

    emit('active')
    expect(setVisibilityAsync).toHaveBeenCalledTimes(2)
    expect(setVisibilityAsync).toHaveBeenLastCalledWith('hidden')
    expect(setStatusBarHidden).toHaveBeenCalledTimes(2)
    expect(setStatusBarHidden).toHaveBeenLastCalledWith(true, 'none')
  })
})
