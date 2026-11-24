import type { AppEntry } from '@stream-deck/shared'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Modal, Pressable, Text, TextInput, View } from 'react-native'
import { ActionButton } from '@/features/connection/components/action-button'
import { connectionManager } from '@/features/connection/connection-manager'
import type { ProfileId } from '@/features/profiles/store'
import { AppIcon } from './app-icon'
import { filterApps } from './app-picker-filter'

export type AppsListRequest = (
  profileId: ProfileId,
  msg: { type: 'apps.list' },
) => Promise<{ apps: AppEntry[] }>

interface AppPickerProps {
  visible: boolean
  profileId: ProfileId
  onSelect: (app: AppEntry) => void
  onClose: () => void
  request?: AppsListRequest
}

type LoadState =
  { status: 'loading' } | { status: 'error' } | { status: 'loaded'; apps: readonly AppEntry[] }

const LOADING: LoadState = { status: 'loading' }
const ROW_HEIGHT = 48

const getItemLayout = (_: ArrayLike<AppEntry> | null | undefined, index: number) => ({
  length: ROW_HEIGHT,
  offset: ROW_HEIGHT * index,
  index,
})

const keyExtractor = (app: AppEntry) => app.id

export function AppPicker({
  visible,
  profileId,
  onSelect,
  onClose,
  request = connectionManager.request,
}: AppPickerProps) {
  const [state, setState] = useState<LoadState>(LOADING)
  const [query, setQuery] = useState('')
  const [attempt, setAttempt] = useState(0)

  // Reset on (re)open or profile change during render — avoids setState inside the effect.
  const openKey = visible ? profileId : null
  const [prevOpenKey, setPrevOpenKey] = useState(openKey)
  if (openKey !== prevOpenKey) {
    setPrevOpenKey(openKey)
    setState(LOADING)
    setQuery('')
  }

  useEffect(() => {
    if (!visible) return
    let active = true
    request(profileId, { type: 'apps.list' })
      .then(({ apps }) => active && setState({ status: 'loaded', apps }))
      .catch(() => active && setState({ status: 'error' }))
    return () => {
      active = false
    }
  }, [visible, profileId, request, attempt])

  const retry = useCallback(() => {
    setState(LOADING)
    setAttempt((n) => n + 1)
  }, [])

  return (
    <Modal
      visible={visible}
      onRequestClose={onClose}
      animationType="fade"
      supportedOrientations={['landscape']}
    >
      <View className="flex-1 gap-4 bg-neutral-950 p-6">
        <View className="flex-row items-center gap-4">
          <Text className="flex-1 text-xl font-semibold text-white">Escolher app</Text>
          <Pressable accessibilityRole="button" onPress={onClose} className="px-3 py-2">
            <Text className="font-semibold text-neutral-300">Fechar</Text>
          </Pressable>
        </View>
        <PickerBody
          profileId={profileId}
          state={state}
          query={query}
          onQueryChange={setQuery}
          onSelect={onSelect}
          onRetry={retry}
        />
      </View>
    </Modal>
  )
}

interface PickerBodyProps {
  profileId: ProfileId
  state: LoadState
  query: string
  onQueryChange: (query: string) => void
  onSelect: (app: AppEntry) => void
  onRetry: () => void
}

function PickerBody({
  profileId,
  state,
  query,
  onQueryChange,
  onSelect,
  onRetry,
}: PickerBodyProps) {
  if (state.status === 'loading') {
    return (
      <View className="flex-1 items-center justify-center">
        <ActivityIndicator testID="app-picker-loading" color="white" />
      </View>
    )
  }
  if (state.status === 'error') {
    return (
      <View className="flex-1 items-center justify-center gap-3">
        <Text accessibilityRole="alert" className="text-red-400">
          Não foi possível carregar os apps.
        </Text>
        <ActionButton label="Tentar novamente" onPress={onRetry} />
      </View>
    )
  }
  if (state.apps.length === 0) return <EmptyMessage />
  return (
    <AppList
      profileId={profileId}
      apps={state.apps}
      query={query}
      onQueryChange={onQueryChange}
      onSelect={onSelect}
    />
  )
}

function EmptyMessage() {
  return (
    <View className="flex-1 items-center justify-center">
      <Text className="text-neutral-400">Nenhum app encontrado</Text>
    </View>
  )
}

interface AppListProps {
  profileId: ProfileId
  apps: readonly AppEntry[]
  query: string
  onQueryChange: (query: string) => void
  onSelect: (app: AppEntry) => void
}

function AppList({ profileId, apps, query, onQueryChange, onSelect }: AppListProps) {
  const filtered = useMemo(() => filterApps(apps, query), [apps, query])
  const renderItem = useCallback(
    ({ item }: { item: AppEntry }) => (
      <Pressable
        accessibilityRole="button"
        onPress={() => onSelect(item)}
        style={{ height: ROW_HEIGHT }}
        className="flex-row items-center gap-3 border-b border-neutral-800 px-4 active:bg-neutral-800"
      >
        <AppIcon profileId={profileId} appId={item.id} name={item.name} size={32} />
        <Text numberOfLines={1} className="flex-1 text-white">
          {item.name}
        </Text>
      </Pressable>
    ),
    [profileId, onSelect],
  )

  return (
    <View className="flex-1 gap-3">
      <TextInput
        value={query}
        onChangeText={onQueryChange}
        placeholder="Buscar app"
        placeholderTextColor="#737373"
        autoCorrect={false}
        autoCapitalize="none"
        className="rounded-lg bg-neutral-900 px-4 py-3 text-white"
      />
      <FlatList
        data={filtered}
        keyExtractor={keyExtractor}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        initialNumToRender={15}
        windowSize={5}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={EmptyMessage}
        className="flex-1 rounded-lg bg-neutral-900"
      />
    </View>
  )
}
