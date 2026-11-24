import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Alert, Text, TextInput, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'
import { removeProfileIcons } from '@/features/deck/icon-cache'
import { GridEditor } from '@/features/profiles/grid-editor'
import { useProfilesStore } from '@/features/profiles/store'

const goBack = () => {
  if (router.canGoBack()) return router.back()
  router.replace('/')
}

export default function ProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const profile = useProfilesStore((s) => s.profiles[id])
  const rename = useProfilesStore((s) => s.rename)
  const remove = useProfilesStore((s) => s.remove)
  const setGrid = useProfilesStore((s) => s.setGrid)
  const [name, setName] = useState(profile?.name ?? '')

  if (!profile) {
    return (
      <View className="flex-1 items-center justify-center gap-4 bg-neutral-950 px-8">
        <Text className="text-xl font-bold text-white">Perfil não encontrado</Text>
        <ActionButton label="Voltar" onPress={goBack} />
      </View>
    )
  }

  const confirmRemove = () =>
    Alert.alert('Excluir perfil', `Excluir "${profile.name}"? Será preciso parear de novo.`, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir',
        style: 'destructive',
        onPress: () => {
          remove(id)
          removeProfileIcons(id)
          goBack()
        },
      },
    ])

  return (
    <View className="flex-1 justify-center gap-4 bg-neutral-950 px-8">
      <Text className="text-xl font-bold text-white">Configurar perfil</Text>
      <TextInput
        accessibilityLabel="Nome do perfil"
        value={name}
        onChangeText={setName}
        onSubmitEditing={() => rename(id, name)}
        className="rounded-lg bg-neutral-900 px-4 py-3 text-white"
        placeholderTextColor="#737373"
        placeholder="Nome do perfil"
      />
      <GridEditor grid={profile.grid} onChange={(grid) => setGrid(id, grid)} />
      <View className="flex-row gap-3">
        <ActionButton label="Salvar" onPress={() => rename(id, name)} />
        <ActionButton label="Excluir perfil" onPress={confirmRemove} />
        <ActionButton label="Voltar" onPress={goBack} />
      </View>
    </View>
  )
}
