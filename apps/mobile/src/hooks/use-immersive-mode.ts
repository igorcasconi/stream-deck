import * as NavigationBar from 'expo-navigation-bar'
import { useEffect } from 'react'
import { setStatusBarHidden } from 'expo-status-bar'
import { AppState } from 'react-native'

// `NavigationBar.setHidden` / `<NavigationBar hidden />` dedupe in JS and skip the native call
// when already "hidden", so they can't re-hide bars Android restored on resume.
// `setVisibilityAsync` always reaches the native module.
// Same for the status bar: system dialogs (e.g. permission prompts) bring it back.
const hideSystemBars = () => {
  NavigationBar.setVisibilityAsync('hidden').catch(() => {})
  setStatusBarHidden(true, 'none')
}

export function useImmersiveMode() {
  useEffect(() => {
    hideSystemBars()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      hideSystemBars()
    })
    return () => subscription.remove()
  }, [])
}
