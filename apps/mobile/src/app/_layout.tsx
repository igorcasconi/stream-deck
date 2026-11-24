import '@/global.css'
import { colors } from '@/constants/theme'
import { useConnectionSync } from '@/features/connection/use-connection'
import { useImmersiveMode } from '@/hooks/use-immersive-mode'
import { queryClient } from '@/lib/query-client'
import { QueryClientProvider } from '@tanstack/react-query'
import { useKeepAwake } from 'expo-keep-awake'
import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { LogBox } from 'react-native'

// NativeWind's css-interop touches RN's deprecated ImageBackground getter on load; not our usage.
LogBox.ignoreLogs(['ImageBackground is deprecated'])

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.background } }

export default function RootLayout() {
  useKeepAwake()
  useImmersiveMode()
  useConnectionSync()

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider value={theme}>
        <StatusBar hidden style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
