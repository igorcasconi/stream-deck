import type { AppEntry } from '@stream-deck/shared'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useConnectionStatus } from '@/features/connection/use-connection'
import { AppPicker } from '@/features/deck/app-picker'
import { DeckPager } from '@/features/deck/deck-pager'
import { LabelEditor } from '@/features/deck/label-editor'
import type { SlotPosition } from '@/features/profiles/grid-layout'
import type { DeckButton, Profile } from '@/features/profiles/store'
import { selectActiveProfile, useProfilesStore } from '@/features/profiles/store'
import { TAB_BAR_SPACE } from '@/features/tabs/floating-tab-bar'

// Connecting/disconnecting the active profile is handled app-wide by `useConnectionSync` (root layout).
// Header (status bar, profile switcher, banner) and the empty state live in the tabs layout.
function Deck({ profile }: { profile: Profile }) {
  const status = useConnectionStatus(profile.id)
  const addButton = useProfilesStore((s) => s.addButton)
  const updateButton = useProfilesStore((s) => s.updateButton)
  const removeButton = useProfilesStore((s) => s.removeButton)
  const moveButton = useProfilesStore((s) => s.moveButton)
  const [organizing, setOrganizing] = useState(false)
  const [pickerAt, setPickerAt] = useState<SlotPosition | null>(null)
  const [editing, setEditing] = useState<DeckButton | null>(null)

  const addApp = (app: AppEntry) => {
    if (pickerAt)
      addButton(profile.id, pickerAt.slot, { appId: app.id, appName: app.name }, pickerAt.page)
    setPickerAt(null)
  }

  const saveLabel = (label: string | undefined) => {
    if (editing) updateButton(profile.id, editing.id, { label })
    setEditing(null)
  }

  return (
    <View style={{ paddingBottom: TAB_BAR_SPACE }} className="flex-1 bg-neutral-950">
      <Pressable
        accessibilityRole="button"
        onPress={() => setOrganizing((on) => !on)}
        className="self-end px-4 py-2"
      >
        <Text className="text-sm font-semibold text-blue-400">
          {organizing ? 'Concluir' : 'Organizar'}
        </Text>
      </Pressable>
      <DeckPager
        profileId={profile.id}
        grid={profile.grid}
        pages={profile.pages}
        online={status === 'online'}
        editing={organizing}
        onAdd={setPickerAt}
        onEdit={setEditing}
        onRemove={(button) => removeButton(profile.id, button.id)}
        onMove={(from, to) => moveButton(profile.id, from, to)}
      />
      <AppPicker
        visible={pickerAt !== null}
        profileId={profile.id}
        onSelect={addApp}
        onClose={() => setPickerAt(null)}
      />
      {editing && (
        <LabelEditor button={editing} onSave={saveLabel} onClose={() => setEditing(null)} />
      )}
    </View>
  )
}

export default function AppsScreen() {
  const profile = useProfilesStore(selectActiveProfile)
  if (!profile) return null
  return <Deck profile={profile} />
}
