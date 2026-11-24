import { Pressable, Text, View } from 'react-native'
import type { Grid } from '@/features/profiles/grid-layout'
import type { DeckButton as DeckButtonData, DeckSlot, ProfileId } from '@/features/profiles/store'
import { DeckButton } from './deck-button'
import { DraggableSlot } from './draggable-slot'
import type { DeckDrag } from './use-deck-drag'

interface DeckGridProps {
  profileId: ProfileId
  grid: Grid
  page: number
  slots: readonly DeckSlot[]
  online: boolean
  onAdd: (slot: number) => void
  onEdit: (button: DeckButtonData) => void
  onRemove: (button: DeckButtonData) => void
  /** Edit mode: filled slots are dragged instead of tapped. */
  drag?: DeckDrag
}

/** Slot indexes per row, row-major. */
const gridRows = ({ rows, cols }: Grid) =>
  Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => row * cols + col),
  )

function EmptySlot({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Adicionar app"
      onPress={onPress}
      className="flex-1 items-center justify-center rounded-xl border-2 border-dashed border-neutral-800 active:bg-neutral-900"
    >
      <Text className="text-3xl text-neutral-600">+</Text>
    </Pressable>
  )
}

export function DeckGrid({
  profileId,
  grid,
  page,
  slots,
  online,
  onAdd,
  onEdit,
  onRemove,
  drag,
}: DeckGridProps) {
  const renderSlot = (index: number) => {
    const button = slots[index]
    if (!button) return <EmptySlot key={index} onPress={() => onAdd(index)} />
    const face = (
      <DeckButton
        key={button.id}
        profileId={profileId}
        button={button}
        online={online}
        onEdit={() => onEdit(button)}
        onRemove={() => onRemove(button)}
      />
    )
    if (!drag) return face
    return (
      <DraggableSlot key={button.id} drag={drag} position={{ page, slot: index }} button={button}>
        {face}
      </DraggableSlot>
    )
  }

  return (
    <View className="flex-1 gap-3 p-4">
      {gridRows(grid).map((row) => (
        <View key={row[0]} className="flex-1 flex-row gap-3">
          {row.map(renderSlot)}
        </View>
      ))}
    </View>
  )
}
