import { useRef, useState } from 'react'
import type {
  HostInstance,
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native'
import { FlatList, useWindowDimensions, View } from 'react-native'
import type { Grid, SlotPosition } from '@/features/profiles/grid-layout'
import { emptyPage, pageSize } from '@/features/profiles/grid-layout'
import type { DeckButton as DeckButtonData, DeckSlot, ProfileId } from '@/features/profiles/store'
import { DeckButton } from './deck-button'
import { DeckGrid } from './deck-grid'
import { DragOverlay } from './drag-overlay'
import type { EdgeZone, Size } from './drop-target'
import { slotSize } from './drop-target'
import { PageIndicator } from './page-indicator'
import { useDeckDrag } from './use-deck-drag'

interface DeckPagerProps {
  profileId: ProfileId
  grid: Grid
  pages: readonly DeckSlot[][]
  online: boolean
  /** Edit mode: buttons are dragged to reorder and paging is driven by the drag. */
  editing?: boolean
  onAdd: (position: SlotPosition) => void
  onEdit: (button: DeckButtonData) => void
  onRemove: (button: DeckButtonData) => void
  onMove?: (from: SlotPosition, to: SlotPosition) => void
}

const hasButtons = (page: readonly DeckSlot[]) => page.some(Boolean)

/** A trailing blank page after the last used one, so buttons can be added to a new page. */
const withBlankPage = (pages: readonly DeckSlot[][], size: number): DeckSlot[][] => {
  const last = pages.at(-1)
  if (last && !hasButtons(last)) return [...pages]
  return [...pages, emptyPage<DeckButtonData>(size)]
}

const noop = () => {}

export function DeckPager({
  profileId,
  grid,
  pages,
  online,
  editing = false,
  onAdd,
  onEdit,
  onRemove,
  onMove = noop,
}: DeckPagerProps) {
  // Window width until the first layout pass reports the real one
  const { width: windowWidth } = useWindowDimensions()
  const [measured, setMeasured] = useState<Size | null>(null)
  const width = measured?.width ?? windowWidth
  const [current, setCurrent] = useState(0)
  // Read by drag callbacks scheduled from earlier renders
  const currentRef = useRef(0)
  const list = useRef<FlatList<DeckSlot[]>>(null)
  const area = useRef<HostInstance>(null)
  const shown = withBlankPage(pages, pageSize(grid))
  const page = Math.min(current, shown.length - 1)

  const showPage = (index: number) => {
    currentRef.current = index
    setCurrent(index)
  }

  const turnPage = (delta: EdgeZone) => {
    const target = Math.min(Math.max(currentRef.current + delta, 0), shown.length - 1)
    if (target === currentRef.current) return
    list.current?.scrollToIndex({ index: target, animated: true })
    showPage(target)
  }

  const drag = useDeckDrag({ grid, currentPage: () => currentRef.current, turnPage, onMove })

  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width: areaWidth, height } = nativeEvent.layout
    setMeasured({ width: areaWidth, height })
    drag.bounds.set((bounds) => ({ ...bounds, width: areaWidth, height }))
    area.current?.measureInWindow((x, y) => drag.bounds.set((bounds) => ({ ...bounds, x, y })))
  }
  const onScrollEnd = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) showPage(Math.round(nativeEvent.contentOffset.x / width))
  }

  const { session } = drag

  return (
    <View className="flex-1">
      <View ref={area} testID="deck-area" className="flex-1" onLayout={onLayout}>
        <FlatList
          ref={list}
          testID="deck-pager"
          horizontal
          pagingEnabled
          scrollEnabled={!editing}
          // The dragged button's slot must stay attached while its page is scrolled away
          removeClippedSubviews={false}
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
                page={index}
                slots={item}
                online={online}
                onAdd={(slot) => onAdd({ page: index, slot })}
                onEdit={onEdit}
                onRemove={onRemove}
                drag={editing ? drag : undefined}
              />
            </View>
          )}
        />
      </View>
      {session && measured && (
        <DragOverlay drag={drag} size={slotSize(measured, grid)}>
          <DeckButton
            profileId={profileId}
            button={session.button}
            online={online}
            onEdit={noop}
            onRemove={noop}
          />
        </DragOverlay>
      )}
      <PageIndicator count={shown.length} current={page} />
    </View>
  )
}
