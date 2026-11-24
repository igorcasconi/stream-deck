import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui'
import { Text, View } from 'react-native'
import { ConnectionBanner } from '@/features/connection/components/connection-banner'
import { useConnectionStatus } from '@/features/connection/use-connection'
import { EmptyState } from '@/features/profiles/empty-state'
import { ProfileSwitcher } from '@/features/profiles/profile-switcher'
import type { Profile } from '@/features/profiles/store'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'
import { StatusBar as DeckStatusBar } from '@/features/status-bar/status-bar'

// Shared by both tabs: the active profile (= computer) drives metrics, media and the deck
function Header({ profile }: { profile: Profile }) {
  const status = useConnectionStatus(profile.id)
  return (
    <>
      <DeckStatusBar profileId={profile.id} />
      <ProfileSwitcher />
      <ConnectionBanner status={status} />
    </>
  )
}

export default function TabsLayout() {
  const profile = useProfilesStore(selectActiveProfile)
  if (!profile) return <EmptyState />

  return (
    <View className="flex-1 bg-neutral-950">
      <Header profile={profile} />
      <Tabs style={{ flex: 1 }}>
        <TabSlot />
        <TabList>
          <TabTrigger name="index" href="/">
            <Text className="text-white">Início</Text>
          </TabTrigger>
          <TabTrigger name="apps" href="/apps">
            <Text className="text-white">Apps</Text>
          </TabTrigger>
        </TabList>
      </Tabs>
    </View>
  )
}
