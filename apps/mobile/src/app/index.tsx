import type { AppEntry } from '@stream-deck/shared'
import { useState } from 'react'
import { View } from 'react-native'
import { ConnectionBanner } from '@/features/connection/components/connection-banner'
import { useConnection } from '@/features/connection/use-connection'
import { AppPicker } from '@/features/deck/app-picker'
import { DeckGrid } from '@/features/deck/deck-grid'
import { LabelEditor } from '@/features/deck/label-editor'
import { EmptyState } from '@/features/profiles/empty-state'
import { ProfileSwitcher } from '@/features/profiles/profile-switcher'
import type { DeckButton, Profile } from '@/features/profiles/store'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'
import { StatusBar as DeckStatusBar } from '@/features/status-bar/status-bar'

// Connecting/disconnecting the active profile is handled app-wide by `useConnectionSync` (root layout).
function Deck({ profile }: { profile: Profile }) {
  const { status } = useConnection(profile.id)
  const addButton = useProfilesStore((s) => s.addButton)
  const updateButton = useProfilesStore((s) => s.updateButton)
  const removeButton = useProfilesStore((s) => s.removeButton)
  const [pickerSlot, setPickerSlot] = useState<number | null>(null)
  const [editing, setEditing] = useState<DeckButton | null>(null)

  const addApp = (app: AppEntry) => {
    if (pickerSlot !== null) addButton(profile.id, pickerSlot, { appId: app.id, appName: app.name })
    setPickerSlot(null)
  }

  const saveLabel = (label: string | undefined) => {
    if (editing) updateButton(profile.id, editing.id, { label })
    setEditing(null)
  }

  return (
    <View className="flex-1 bg-neutral-950">
      <DeckStatusBar profileId={profile.id} />
      <ProfileSwitcher />
      <ConnectionBanner status={status} />
      <DeckGrid
        profileId={profile.id}
        slots={profile.pages[0]}
        online={status === 'online'}
        onAdd={setPickerSlot}
        onEdit={setEditing}
        onRemove={(button) => removeButton(profile.id, button.id)}
      />
      <AppPicker
        visible={pickerSlot !== null}
        profileId={profile.id}
        onSelect={addApp}
        onClose={() => setPickerSlot(null)}
      />
      {editing && (
        <LabelEditor button={editing} onSave={saveLabel} onClose={() => setEditing(null)} />
      )}
    </View>
  )
}

export default function DeckScreen() {
  const profile = useProfilesStore(selectActiveProfile)
  if (!profile) return <EmptyState />
  return <Deck profile={profile} />
}
