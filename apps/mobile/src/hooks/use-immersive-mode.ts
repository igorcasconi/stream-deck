import * as NavigationBar from 'expo-navigation-bar'
import { useEffect } from 'react'
import { AppState } from 'react-native'

// `NavigationBar.setHidden` / `<NavigationBar hidden />` dedupe in JS and skip the native call
// when already "hidden", so they can't re-hide bars Android restored on resume.
// `setVisibilityAsync` always reaches the native module.
const hideNavigationBar = () => {
  NavigationBar.setVisibilityAsync('hidden').catch(() => {})
}

export function useImmersiveMode() {
  useEffect(() => {
    hideNavigationBar()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return
      hideNavigationBar()
    })
    return () => subscription.remove()
  }, [])
}
