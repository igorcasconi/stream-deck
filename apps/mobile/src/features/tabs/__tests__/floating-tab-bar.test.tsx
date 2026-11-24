import { fireEvent, render, screen } from '@testing-library/react-native'
import { Text, View } from 'react-native'
import type { ComponentRef } from 'react'
import { createRef } from 'react'
import { FloatingTabBar } from '../floating-tab-bar'
import { TabButton } from '../tab-button'

describe('FloatingTabBar', () => {
  it('renders its tabs over an Android blur', async () => {
    await render(
      <FloatingTabBar blurTarget={createRef<ComponentRef<typeof View>>()}>
        <Text>tab</Text>
      </FloatingTabBar>,
    )
    expect(screen.getByText('tab')).toBeTruthy()
  })
})

describe('TabButton', () => {
  it('exposes an accessible, selected tab that forwards presses', async () => {
    const onPress = jest.fn()
    await render(<TabButton icon="home" label="Início" isFocused onPress={onPress} />)
    const tab = screen.getByRole('tab', { name: 'Início' })
    expect(tab).toBeSelected()
    await fireEvent.press(tab)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('is not selected when unfocused', async () => {
    await render(<TabButton icon="grid_view" label="Apps" />)
    expect(screen.getByRole('tab', { name: 'Apps' })).not.toBeSelected()
  })
})
