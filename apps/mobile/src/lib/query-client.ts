import { focusManager, QueryClient } from '@tanstack/react-query'
import { AppState } from 'react-native'

// React Native has no window focus: treat "app became active" as focus so stale queries refetch
focusManager.setEventListener((setFocused) => {
  const subscription = AppState.addEventListener('change', (state) =>
    setFocused(state === 'active'),
  )
  return () => subscription.remove()
})

export const queryClient = new QueryClient()
