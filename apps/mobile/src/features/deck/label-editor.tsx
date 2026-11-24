import { useState } from 'react'
import { Modal, Text, TextInput, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'
import type { DeckButton } from '@/features/profiles/store'

interface LabelEditorProps {
  button: DeckButton
  /** Blank label → `undefined` (falls back to the app name). */
  onSave: (label: string | undefined) => void
  onClose: () => void
}

// Alert.prompt is iOS-only, so label editing needs its own modal on Android.
export function LabelEditor({ button, onSave, onClose }: LabelEditorProps) {
  const [label, setLabel] = useState(button.label ?? '')
  const save = () => onSave(label.trim() || undefined)

  return (
    <Modal transparent visible onRequestClose={onClose} supportedOrientations={['landscape']}>
      <View className="flex-1 items-center justify-center bg-black/70">
        <View className="w-96 gap-4 rounded-xl bg-neutral-900 p-6">
          <Text className="text-lg font-semibold text-white">Editar rótulo</Text>
          <TextInput
            autoFocus
            accessibilityLabel="Rótulo"
            value={label}
            onChangeText={setLabel}
            onSubmitEditing={save}
            placeholder={button.appName}
            placeholderTextColor="#737373"
            className="rounded-lg bg-neutral-800 px-4 py-3 text-white"
          />
          <View className="flex-row justify-end gap-3">
            <ActionButton label="Cancelar" onPress={onClose} />
            <ActionButton label="Salvar" onPress={save} />
          </View>
        </View>
      </View>
    </Modal>
  )
}
