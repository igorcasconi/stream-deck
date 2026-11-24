import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { createGestureController } from 'react-native-gesture-handler/jest-utils'
import type { DeckSlot } from '@/features/profiles/store'
import { connectionManager } from '@/features/connection/connection-manager'
import { DeckPager } from '../deck-pager'
import { EDGE_HOLD_MS } from '../use-deck-drag'

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(() => Promise.resolve()),
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}))
jest.mock('@/features/connection/connection-manager', () => ({
  connectionManager: { request: jest.fn() },
}))

const GRID = { rows: 1, cols: 2 }
const button = (id: string) => ({ id, appId: `app.${id}`, appName: id.toUpperCase() })

const setup = async (pages: DeckSlot[][], editing = false) => {
  const onAdd = jest.fn()
  const onMove = jest.fn()
  await render(
    <DeckPager
      profileId="p1"
      grid={GRID}
      pages={pages}
      online
      editing={editing}
      onAdd={onAdd}
      onEdit={jest.fn()}
      onRemove={jest.fn()}
      onMove={onMove}
    />,
    { wrapper: GestureHandlerRootView },
  )
  return { onAdd, onMove }
}

// Page area 400×200 at the window origin: slot 0 spans x 16–194, slot 1 x 206–384
const layoutArea = () =>
  fireEvent(screen.getByTestId('deck-area'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 200 } },
  })

const at = (x: number, y = 100) => ({ absoluteX: x, absoluteY: y })
type At = ReturnType<typeof at>

/** Drives the pan of button `id`; points are in window coordinates. */
const grab = (id: string) => {
  const pan = createGestureController(`drag-${id}`)
  const step = (run: () => void) => act(async () => run())
  return {
    lift: (point: At) =>
      step(() => {
        pan.begin({ x: 10, y: 10, ...point })
        pan.activate({ x: 10, y: 10, ...point })
      }),
    move: (point: At) => step(() => pan.update(point)),
    drop: (point: At) => step(() => pan.end(point)),
    cancel: () => step(() => pan.cancel()),
  }
}

const dragTo = async (id: string, from: At, to: At) => {
  const pan = grab(id)
  await pan.lift(from)
  await pan.move(to)
  await pan.drop(to)
}

const addSlots = () => screen.getAllByRole('button', { name: 'Adicionar app' })

beforeEach(() => jest.clearAllMocks())

describe('DeckPager', () => {
  it('renders every page plus a blank one for new buttons', async () => {
    await setup([
      [button('a'), button('b')],
      [button('c'), null],
    ])
    expect(screen.getByRole('button', { name: 'A' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'C' })).toBeTruthy()
    expect(addSlots()).toHaveLength(1 + 2)
    expect(screen.getByLabelText('Página 1 de 3')).toBeTruthy()
  })

  it('an empty last page is not duplicated and a single page hides the indicator', async () => {
    await setup([[null, null]])
    expect(addSlots()).toHaveLength(2)
    expect(screen.queryByLabelText(/Página/)).toBeNull()
  })

  it('adding reports the page and slot', async () => {
    const { onAdd } = await setup([[button('a'), button('b')]])
    await fireEvent.press(addSlots()[1])
    expect(onAdd.mock.calls).toEqual([[{ page: 1, slot: 1 }]])
  })

  it('the indicator follows the page scrolled to', async () => {
    await setup([
      [button('a'), button('b')],
      [button('c'), null],
    ])
    const pager = screen.getByTestId('deck-pager')
    await fireEvent(pager, 'layout', { nativeEvent: { layout: { width: 400, height: 200 } } })
    await fireEvent(pager, 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 400, y: 0 } },
    })
    expect(screen.getByLabelText('Página 2 de 3')).toBeTruthy()
  })

  describe('edit mode', () => {
    it('dropping on a slot moves the button there', async () => {
      const { onMove } = await setup([[button('a'), null]], true)
      await layoutArea()
      await dragTo('a', at(100), at(300))
      expect(onMove.mock.calls).toEqual([
        [
          { page: 0, slot: 0 },
          { page: 0, slot: 1 },
        ],
      ])
    })

    it('holding near the right edge turns the page before the drop', async () => {
      jest.useFakeTimers({ doNotFake: ['queueMicrotask'] })
      try {
        const { onMove } = await setup([[button('a'), button('b')]], true)
        await layoutArea()
        const pan = grab('a')
        await pan.lift(at(100))
        await pan.move(at(395))
        await act(async () => jest.advanceTimersByTime(EDGE_HOLD_MS))
        expect(screen.getByLabelText('Página 2 de 2')).toBeTruthy()
        await pan.move(at(100))
        await pan.drop(at(100))
        expect(onMove.mock.calls).toEqual([
          [
            { page: 0, slot: 0 },
            { page: 1, slot: 0 },
          ],
        ])
      } finally {
        jest.useRealTimers()
      }
    })

    it('dropping on its own slot, outside the area or cancelling does not move', async () => {
      const { onMove } = await setup([[button('a'), null]], true)
      await layoutArea()
      await dragTo('a', at(100), at(120))
      await dragTo('a', at(100), at(300, 260))
      const pan = grab('a')
      await pan.lift(at(100))
      await pan.move(at(300))
      await pan.cancel()
      expect(onMove).not.toHaveBeenCalled()
    })

    it('tapping a button while organizing does not launch it', async () => {
      await setup([[button('a'), null]], true)
      await fireEvent.press(screen.getByRole('button', { name: 'A' }))
      expect(connectionManager.request).not.toHaveBeenCalled()
    })
  })
})
