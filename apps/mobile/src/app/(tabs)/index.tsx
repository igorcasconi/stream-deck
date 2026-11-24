import { HomeScreen } from '@/features/home/home-screen'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'

export default function HomeTab() {
  const profile = useProfilesStore(selectActiveProfile)
  if (!profile) return null
  return <HomeScreen profileId={profile.id} />
}
