import '@/global.css'
import { colors } from '@/constants/theme'
import { useConnectionSync } from '@/features/connection/use-connection'
import { useImmersiveMode } from '@/hooks/use-immersive-mode'
import { useKeepAwake } from 'expo-keep-awake'
import { DarkTheme, Stack, ThemeProvider } from 'expo-router'
import { StatusBar } from 'expo-status-bar'

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.background } }

export default function RootLayout() {
  useKeepAwake()
  useImmersiveMode()
  useConnectionSync()

  return (
    <ThemeProvider value={theme}>
      <StatusBar hidden style="light" />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </ThemeProvider>
  )
}
