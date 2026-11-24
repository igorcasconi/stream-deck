import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useProfilesStore } from './store'

export function ProfileSwitcher() {
  const profiles = useProfilesStore((s) => s.profiles)
  const activeId = useProfilesStore((s) => s.activeId)
  const setActive = useProfilesStore((s) => s.setActive)

  if (!activeId) return null

  return (
    <View className="flex-row items-center gap-3 bg-neutral-900 px-4 py-2">
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2"
      >
        {Object.values(profiles).map(({ id, name }) => (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: id === activeId }}
            onPress={() => setActive(id)}
            className={`rounded-full px-4 py-2 ${id === activeId ? 'bg-neutral-100' : 'bg-neutral-800 active:bg-neutral-700'}`}
          >
            <Text className={id === activeId ? 'font-semibold text-neutral-950' : 'text-white'}>
              {name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Parear outro computador"
        onPress={() => router.push('/pair')}
        className="rounded-lg bg-neutral-800 px-4 py-2 active:bg-neutral-700"
      >
        <Text className="text-white">+ Parear</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Configurar perfil"
        onPress={() => router.push({ pathname: '/profile/[id]', params: { id: activeId } })}
        className="rounded-lg bg-neutral-800 px-4 py-2 active:bg-neutral-700"
      >
        <Text className="text-white">Configurar</Text>
      </Pressable>
    </View>
  )
}
