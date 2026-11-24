import { BlurTargetView } from 'expo-blur'
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui'
import type { ComponentRef } from 'react'
import { useRef } from 'react'
import { View } from 'react-native'
import { ConnectionBanner } from '@/features/connection/components/connection-banner'
import { useConnectionStatus } from '@/features/connection/use-connection'
import { EmptyState } from '@/features/profiles/empty-state'
import { ProfileSwitcher } from '@/features/profiles/profile-switcher'
import type { Profile } from '@/features/profiles/store'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'
import { StatusBar as DeckStatusBar } from '@/features/status-bar/status-bar'
import { FloatingTabBar } from '@/features/tabs/floating-tab-bar'
import { TabButton } from '@/features/tabs/tab-button'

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

// The bar sits outside the blur target: Android blurs the target's content behind the bar
function ProfileTabs() {
  const blurTarget = useRef<ComponentRef<typeof View>>(null)
  return (
    <Tabs style={{ flex: 1 }}>
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
        <TabSlot />
      </BlurTargetView>
      <TabList asChild>
        <FloatingTabBar blurTarget={blurTarget}>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="home" label="Início" />
          </TabTrigger>
          <TabTrigger name="apps" href="/apps" asChild>
            <TabButton icon="grid_view" label="Apps" />
          </TabTrigger>
        </FloatingTabBar>
      </TabList>
    </Tabs>
  )
}

export default function TabsLayout() {
  const profile = useProfilesStore(selectActiveProfile)
  if (!profile) return <EmptyState />

  return (
    <View className="flex-1 bg-neutral-950">
      <Header profile={profile} />
      <ProfileTabs />
    </View>
  )
}
