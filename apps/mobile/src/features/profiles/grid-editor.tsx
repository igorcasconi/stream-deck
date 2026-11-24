import { Pressable, Text, View } from 'react-native'
import type { Grid } from './grid-layout'
import { GRID_LIMITS } from './grid-layout'

interface GridEditorProps {
  grid: Grid
  onChange: (grid: Grid) => void
}

interface StepperProps {
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

function StepButton({
  label,
  symbol,
  disabled,
  onPress,
}: {
  label: string
  symbol: string
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-10 w-10 items-center justify-center rounded-lg bg-neutral-800 active:bg-neutral-700 ${disabled ? 'opacity-40' : ''}`}
    >
      <Text className="text-lg font-semibold text-white">{symbol}</Text>
    </Pressable>
  )
}

function Stepper({ label, value, min, max, onChange }: StepperProps) {
  return (
    <View className="flex-row items-center gap-3">
      <Text className="w-20 text-neutral-300">{label}</Text>
      <StepButton
        label={`Menos ${label.toLowerCase()}`}
        symbol="−"
        disabled={value <= min}
        onPress={() => onChange(value - 1)}
      />
      <Text
        accessibilityLabel={`${label}: ${value}`}
        className="w-6 text-center text-lg text-white"
      >
        {value}
      </Text>
      <StepButton
        label={`Mais ${label.toLowerCase()}`}
        symbol="+"
        disabled={value >= max}
        onPress={() => onChange(value + 1)}
      />
    </View>
  )
}

/** Changes apply immediately; buttons that no longer fit move to the next pages. */
export function GridEditor({ grid, onChange }: GridEditorProps) {
  return (
    <View className="gap-2">
      <Text className="text-neutral-400">
        Grade (botões que não couberem vão para a próxima página)
      </Text>
      <Stepper
        label="Linhas"
        value={grid.rows}
        {...GRID_LIMITS.rows}
        onChange={(rows) => onChange({ ...grid, rows })}
      />
      <Stepper
        label="Colunas"
        value={grid.cols}
        {...GRID_LIMITS.cols}
        onChange={(cols) => onChange({ ...grid, cols })}
      />
    </View>
  )
}
