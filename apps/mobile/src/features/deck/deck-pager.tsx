import { useState } from 'react'
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native'
import { FlatList, useWindowDimensions, View } from 'react-native'
import type { Grid, SlotPosition } from '@/features/profiles/grid-layout'
import { emptyPage, pageSize } from '@/features/profiles/grid-layout'
import type { DeckButton as DeckButtonData, DeckSlot, ProfileId } from '@/features/profiles/store'
import { DeckGrid } from './deck-grid'
import { PageIndicator } from './page-indicator'

interface DeckPagerProps {
  profileId: ProfileId
  grid: Grid
  pages: readonly DeckSlot[][]
  online: boolean
  onAdd: (position: SlotPosition) => void
  onEdit: (button: DeckButtonData) => void
  onRemove: (button: DeckButtonData) => void
}

const hasButtons = (page: readonly DeckSlot[]) => page.some(Boolean)

/** A trailing blank page after the last used one, so buttons can be added to a new page. */
const withBlankPage = (pages: readonly DeckSlot[][], size: number): DeckSlot[][] => {
  const last = pages.at(-1)
  if (last && !hasButtons(last)) return [...pages]
  return [...pages, emptyPage<DeckButtonData>(size)]
}

export function DeckPager({
  profileId,
  grid,
  pages,
  online,
  onAdd,
  onEdit,
  onRemove,
}: DeckPagerProps) {
  // Window width until the first layout pass reports the real one
  const { width: windowWidth } = useWindowDimensions()
  const [measured, setMeasured] = useState<number | null>(null)
  const width = measured ?? windowWidth
  const [current, setCurrent] = useState(0)
  const shown = withBlankPage(pages, pageSize(grid))
  const page = Math.min(current, shown.length - 1)

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => setMeasured(nativeEvent.layout.width)
  const onScrollEnd = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) setCurrent(Math.round(nativeEvent.contentOffset.x / width))
  }

  return (
    <View className="flex-1" onLayout={onLayout}>
      <FlatList
        testID="deck-pager"
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={shown}
        keyExtractor={(_, index) => String(index)}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={onScrollEnd}
        renderItem={({ item, index }) => (
          <View style={{ width }}>
            <DeckGrid
              profileId={profileId}
              grid={grid}
              slots={item}
              online={online}
              onAdd={(slot) => onAdd({ page: index, slot })}
              onEdit={onEdit}
              onRemove={onRemove}
            />
          </View>
        )}
      />
      <PageIndicator count={shown.length} current={page} />
    </View>
  )
}
